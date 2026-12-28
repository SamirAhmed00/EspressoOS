// Owner-area API layer over the foundation client (src/lib/api/client.ts).
// All paths are tenant-relative; tapi() prefixes /t/{slug}/api/v1.
// Schemas verified against OpenAPI v1.json (2026-12-25). Numeric fields may
// arrive as number|string (OpenAPI double/int pattern), so coerce with n().
import { useMutation, useQuery, useQueryClient, type UseQueryOptions } from "@tanstack/react-query";
import { toast } from "sonner";
import { ApiError, tapi, type ApiOptions } from "@/lib/api/client";

export type Num = number | string;
export const n = (v: Num | null | undefined): number => (v == null ? 0 : Number(v) || 0);

export interface Page<T> {
  items: T[];
  page: Num;
  pageSize: Num;
  totalCount?: Num | null;
  hasNextPage: boolean;
}

export function qs(params: Record<string, string | number | boolean | undefined | null>): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params))
    if (v !== undefined && v !== null && v !== "") p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : "";
}

/** Fetch every page of an OffsetPage endpoint (or a plain array endpoint). */
export async function listAll<T>(
  path: string,
  params: Record<string, string | number | boolean | undefined | null> = {},
  maxPages = 20,
): Promise<T[]> {
  const out: T[] = [];
  for (let page = 1; page <= maxPages; page++) {
    const data = await tapi<Page<T> | T[]>(
      `${path}${qs({ ...params, Page: page, PageSize: 100, IncludeTotalCount: false })}`,
    );
    if (Array.isArray(data)) return data;
    out.push(...(data.items ?? []));
    if (!data.hasNextPage) break;
  }
  return out;
}

/** Fan a BranchId-required list endpoint out over branches and merge. */
export async function listByBranches<T extends { branchId?: string }>(
  path: string,
  branchIds: string[],
  params: Record<string, string | number | boolean | undefined | null> = {},
): Promise<(T & { branchId: string })[]> {
  const per = await Promise.all(
    branchIds.map(async (branchId) => {
      const rows = await listAll<T>(path, { ...params, BranchId: branchId });
      return rows.map((r) => ({ ...r, branchId: r.branchId ?? branchId }));
    }),
  );
  return per.flat();
}

/** Count pending orders across branches using PageSize=1 + IncludeTotalCount=true (avoids downloading full history). */
export async function countPendingOrders(branchIds: string[]): Promise<number> {
  if (branchIds.length === 0) return 0;
  const counts = await Promise.all(
    branchIds.map(async (branchId) => {
      const data = await tapi<Page<OrderItem> | OrderItem[]>(
        `/orders${qs({
          BranchId: branchId,
          Status: "Pending",
          Page: 1,
          PageSize: 1,
          IncludeTotalCount: true,
        })}`,
      );
      if (Array.isArray(data)) return data.filter((o) => isPendingOrder(o.status)).length;
      return data.totalCount != null ? n(data.totalCount) : (data.items?.length ?? 0);
    }),
  );
  return counts.reduce((sum, c) => sum + c, 0);
}

/** Fetch only the first page of recent orders per branch (for dashboard preview widgets). */
export async function listRecentOrders(
  branchIds: string[],
  perBranch = 20,
): Promise<OrderItem[]> {
  if (branchIds.length === 0) return [];
  const per = await Promise.all(
    branchIds.map(async (branchId) => {
      const data = await tapi<Page<OrderItem> | OrderItem[]>(
        `/orders${qs({
          BranchId: branchId,
          Page: 1,
          PageSize: perBranch,
          IncludeTotalCount: false,
        })}`,
      );
      const rows = Array.isArray(data) ? data : (data.items ?? []);
      return rows.map((r) => ({ ...r, branchId: r.branchId ?? branchId }));
    }),
  );
  return per.flat();
}

type QOpts<T> = Omit<UseQueryOptions<T, Error>, "queryKey" | "queryFn">;
export function useTQuery<T>(key: unknown[], fn: () => Promise<T>, opts?: QOpts<T>) {
  return useQuery<T, Error>({
    queryKey: key,
    queryFn: fn,
    staleTime: 15_000,
    retry: 1,
    refetchOnWindowFocus: false,
    refetchIntervalInBackground: false,
    ...opts,
  });
}
export const tget =
  <T>(path: string) =>
  () =>
    tapi<T>(path);
/** GET that maps a backend 404 (resource not provisioned yet) to null. */
export const tgetOrNull =
  <T>(path: string) =>
  async (): Promise<T | null> => {
    try {
      return await tapi<T>(path);
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) return null;
      throw e;
    }
  };

/** Mutation with toast + invalidation of the given query-key prefixes. */
export function useTMutation<TVars, TData = unknown>(
  fn: (vars: TVars) => Promise<TData>,
  opts: { invalidate?: unknown[][]; success?: string; error?: string } = {},
) {
  const qc = useQueryClient();
  return useMutation<TData, Error, TVars>({
    mutationFn: fn,
    onSuccess: () => {
      for (const k of opts.invalidate ?? [["owner"]]) void qc.invalidateQueries({ queryKey: k });
      if (opts.success) toast.success(opts.success);
    },
    onError: (e) => toast.error(opts.error ?? e.message),
  });
}
export const tpost = <T = unknown>(
  path: string,
  body?: unknown,
  headers?: Record<string, string>,
) =>
  tapi<T>(path, {
    method: "POST",
    ...(body !== undefined ? { body } : {}),
    ...(headers ? { headers } : {}),
  } satisfies ApiOptions);
export const tput = <T = unknown>(path: string, body: unknown) =>
  tapi<T>(path, { method: "PUT", body });
/** Fresh Idempotency-Key header (required by cash/inventory/import-apply). */
export const idemHeaders = (): Record<string, string> => ({
  "Idempotency-Key":
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`,
});

/** "PendingReview" -> "pending_review" for StatusBadge keys. */
export const statusKey = (s: string | null | undefined): string =>
  (s ?? "").replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase();

const STATUS_LABELS: Record<string, [string, string]> = {
  active: ["Active", "نشط"],
  inactive: ["Inactive", "غير نشط"],
  suspended: ["Suspended", "معلّق"],
  retired: ["Retired", "متقاعد"],
  open: ["Open", "مفتوحة"],
  closed: ["Closed", "مغلقة"],
  confirmed: ["Confirmed", "مؤكد"],
  pending_review: ["Pending review", "بانتظار المراجعة"],
  rejected: ["Rejected", "مرفوض"],
  pending: ["Waiting acceptance", "بانتظار القبول"],
  accepted: ["Accepted", "مقبول"],
  preparing: ["Preparing", "قيد التحضير"],
  ready: ["Ready", "جاهز"],
  served: ["Served", "تم التقديم"],
  cancelled: ["Cancelled", "ملغي"],
  canceled: ["Cancelled", "ملغي"],
  completed: ["Completed", "مكتمل"],
  submitted: ["Submitted", "تم الإرسال"],
  new: ["New", "جديد"],
  in_review: ["In review", "قيد المراجعة"],
  approved: ["Approved", "معتمد"],
  low_stock: ["Low stock", "مخزون منخفض"],
  near_expiry: ["Near expiry", "قرب الانتهاء"],
  expired: ["Expired", "منتهي"],
  resolved: ["Resolved", "تم الحل"],
  awaiting_voucher: ["Awaiting voucher", "بانتظار القسيمة"],
  awaiting_payment: ["Awaiting payment", "بانتظار الدفع"],
  released: ["Released", "تم الإصدار"],
  cash: ["Cash", "نقدي"],
  online: ["Online", "أونلاين"],
  hybrid: ["Hybrid", "مختلط"],
  receive: ["Received", "استلام"],
  consume: ["Consumed", "استهلاك"],
  waste: ["Waste", "هدر"],
  adjust: ["Adjustment", "تسوية"],
  queued: ["Queued", "في الانتظار"],
  printing: ["Printing", "جارٍ الطباعة"],
  printed: ["Printed", "تمت الطباعة"],
  failed: ["Failed", "فشل"],
  succeeded: ["Succeeded", "نجح"],
  claimed: ["Claimed", "تم الاستلام"],
  revoked: ["Revoked", "ملغي"],
  assigned: ["Assigned", "مُسند"],
  unassigned: ["Unassigned", "غير مُسند"],
  station_inactive: ["Station inactive", "المحطة غير مفعلة"],
  branch_inactive: ["Branch inactive", "الفرع غير مفعل"],
  free: ["Free", "مجاني"],
  paid: ["Paid", "مدفوع"],
  past_due: ["Past due", "متأخر السداد"],
  trial: ["Trial", "تجريبي"],
  draft: ["Draft", "مسودة"],
  applied: ["Applied", "تم التطبيق"],
  discarded: ["Discarded", "تم التجاهل"],
  extracted: ["Extracted", "تم الاستخراج"],
  extracting: ["Extracting", "جارٍ الاستخراج"],
  uploaded: ["Uploaded", "تم الرفع"],
  valid: ["Valid", "صالح"],
  invalid: ["Invalid", "غير صالح"],
};
export function statusLabel(
  s: string | null | undefined,
  t: (en: string, ar: string) => string,
): string {
  const m = STATUS_LABELS[statusKey(s)];
  return m ? t(m[0], m[1]) : (s ?? "—");
}
export const isPendingOrder = (s: string) =>
  ["pending", "submitted", "new", "awaiting_acceptance", "received"].includes(statusKey(s));

// ---- shared entity types (OpenAPI) ----
export interface Branch {
  id: string;
  name: string;
  lifecycleStatus: string;
  address?: string | null;
  contactPhone?: string | null;
  openingHoursSummary?: string | null;
  createdAt: string;
  updatedAt: string;
  concurrencyToken: string;
}
export interface CafeProfile {
  cafeName: string;
  logoMediaReference?: string | null;
  primaryColor?: string | null;
  secondaryColor?: string | null;
  accentColor?: string | null;
  contactPhone?: string | null;
  contactEmail?: string | null;
  contactAddress?: string | null;
  timezone: string;
  currency: string;
  concurrencyToken: string;
}
export interface OrderLine {
  productName: string;
  sizeName: string;
  quantity: Num;
  stationName?: string | null;
  addonNames: string[];
}
export interface OrderItem {
  id: string;
  orderNumber: Num;
  tableNumber?: Num | null;
  serviceType: string;
  status: string;
  guestDisplayName: string;
  submittedAt: string;
  responseDeadline: string;
  updatedAt: string;
  totalAmount: Num;
  items: OrderLine[];
  suggestMute?: boolean;
  branchId: string;
}
export interface BillListItem {
  id: string;
  branchId: string;
  tableId?: string | null;
  tableNumber?: Num | null;
  status: string;
  publicReference: string;
  openedAt: string;
  closedAt?: string | null;
  totalAmount: Num;
  paidAmount: Num;
  remainingAmount: Num;
}
export interface BillDetail extends Omit<BillListItem, "tableNumber"> {
  closeReason?: string | null;
  settlementType?: string | null;
  receiptId?: string | null;
  groups: {
    guestDisplayName: string;
    totalAmount: Num;
    paidAmount: Num;
    remainingAmount: Num;
    orders: {
      id: string;
      orderNumber: Num;
      totalAmount: Num;
      paidAmount: Num;
      submittedAt: string;
    }[];
  }[];
}
export interface PaymentItem {
  id: string;
  billId: string;
  method: string;
  status: string;
  amount: Num;
  claimedAmount?: Num | null;
  note?: string | null;
  createdAt: string;
  confirmedAt?: string | null;
  branchId: string;
}
export interface ReceiptDetail {
  receiptNumber: string;
  issuedAt: string;
  totalAmount: Num;
  paidAmount: Num;
  remainingAmount: Num;
  groups: {
    guestDisplayName: string;
    totalAmount: Num;
    lines: {
      productName: string;
      sizeName: string;
      addons?: string | null;
      quantity: Num;
      unitPrice: Num;
      lineTotal: Num;
      wifiCode?: string | null;
    }[];
  }[];
  payments: { method: string; amount: Num; confirmedAt: string }[];
}
export interface DashboardResponse {
  metricDefinitions: {
    key: string;
    label: string;
    formula: string;
    includes: string[];
    excludes: string[];
  }[];
  metrics: {
    sales: Num;
    collected: Num;
    orders: Num;
    averageOrderValue?: Num | null;
    paymentSplit: { cash: Num; online: Num };
    bestSellersByQuantity: { productId: string; name: string; quantity: Num; sales: Num }[];
    bestSellersBySales: { productId: string; name: string; quantity: Num; sales: Num }[];
    peakHours: { hour: Num; orders: Num }[];
    wifiAttachRate: { rate?: Num | null; reason?: string | null };
    nearExpiryItems: {
      itemId: string;
      itemName: string;
      branchId: string;
      batchId: string;
      expiryDate: string;
    }[];
  };
  leakage: { signalCount: Num };
}
export interface InsightsResponse {
  source: string;
  generatedAt: string;
  reason?: string | null;
  cards: {
    title: string;
    evidence: { key: string; value: Num }[];
    recommendation: string;
    confidence: Num;
  }[];
}
