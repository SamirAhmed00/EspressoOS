// Staff workspace ↔ real backend wiring (OpenAPI v1, tenant prefix /t/{slug}/api/v1).
// Shapes below are copied from ~/workspace/user/files/v1.json. Status fields are
// plain strings in the API (no enum), so normalizeStatus() maps defensively and
// unknown values pass through lower-cased (StatusBadge renders them as-is).
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { tapi, getSession, type TenantMe } from "@/lib/api/client";

export const num = (v: number | string | null | undefined) => Number(v ?? 0);
// Idempotency-Key must be 8–64 chars of [A-Za-z0-9_-] (OpenAPI); the fallback
// avoids Math.random()'s "." so it stays inside that charset.
export const idem = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `idem-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e9).toString(36)}`;
export interface Page<T> { items: T[]; page: number; pageSize: number; totalCount?: number | null; hasNextPage: boolean }

/** Backend caps PageSize at 100 (200 → 400 Validation.Failed, verified live),
 *  so fetch page-by-page at 100 and merge into one Page for existing consumers.
 *  `stop` ends the loop early once a page is past what the UI shows (e.g.
 *  orders older than today) so polling never walks the whole history. */
export async function pageAll<T>(
  fetchPage: (page: number) => Promise<Page<T>>,
  stop?: (pageItems: T[]) => boolean,
): Promise<Page<T>> {
  const items: T[] = [];
  let last: Page<T> | undefined;
  for (let page = 1; page <= 50; page++) {
    last = await fetchPage(page);
    const pageItems = last.items ?? [];
    items.push(...pageItems);
    if (!last.hasNextPage || stop?.(pageItems)) break;
  }
  return { ...last!, items, page: 1, pageSize: items.length, hasNextPage: false };
}
const beforeToday = (iso: string | null | undefined) => {
  if (!iso) return false;
  const d = new Date(iso); const n = new Date();
  return d < new Date(n.getFullYear(), n.getMonth(), n.getDate());
};

export type OrderStatus = "pending" | "accepted" | "preparing" | "ready" | "served" | "rejected" | "cancelled" | "expired" | string;
export function normalizeStatus(raw: string | null | undefined): OrderStatus {
  const s = (raw ?? "").toLowerCase().replace(/[\s_-]/g, "");
  if (["pending", "submitted", "new", "awaitingacceptance", "awaitingresponse", "created"].includes(s)) return "pending";
  if (["accepted", "confirmed"].includes(s)) return "accepted";
  if (["preparing", "inpreparation", "inprogress", "started"].includes(s)) return "preparing";
  if (["ready", "readyforservice", "readytoserve"].includes(s)) return "ready";
  if (["served", "completed", "delivered", "handedover", "closed"].includes(s)) return "served";
  if (["rejected", "declined"].includes(s)) return "rejected";
  if (["cancelled", "canceled", "voided"].includes(s)) return "cancelled";
  if (["expired", "timedout", "timeout"].includes(s)) return "expired";
  return (raw ?? "").toLowerCase();
}

export interface Branch { id: string; name: string; lifecycleStatus: string; address?: string | null }
export interface OrderLine { productName: string; sizeName: string; quantity: number; stationName?: string | null; addonNames: string[] }
export interface OrderFeedItem {
  id: string; orderNumber: number; tableNumber?: number | null; serviceType: string; status: string;
  guestDisplayName: string; submittedAt: string; responseDeadline: string; updatedAt: string;
  totalAmount: number; items: OrderLine[]; suggestMute?: boolean;
}
export interface BillListItem {
  id: string; branchId: string; tableId?: string | null; tableNumber?: number | null; status: string;
  publicReference: string; openedAt: string; closedAt?: string | null;
  totalAmount: number; paidAmount: number; remainingAmount: number;
}
export interface BillDetail extends BillListItem {
  closeReason?: string | null; settlementType?: string | null; receiptId?: string | null;
  groups: { guestDisplayName: string; totalAmount: number; paidAmount: number; remainingAmount: number;
    orders: { id: string; orderNumber: number; totalAmount: number; paidAmount: number; submittedAt: string }[] }[];
}
export interface PaymentItem {
  id: string; billId: string; method: string; status: string; amount: number;
  claimedAmount?: number | null; note?: string | null; createdAt: string; confirmedAt?: string | null;
}
export interface ReceiptDetail {
  receiptNumber: string; issuedAt: string; totalAmount: number; paidAmount: number; remainingAmount: number;
  groups: { guestDisplayName: string; totalAmount: number;
    lines: { productName: string; sizeName: string; addons?: string | null; quantity: number; unitPrice: number; lineTotal: number; wifiCode?: string | null }[] }[];
  payments: { method: string; amount: number; confirmedAt: string }[];
}
export interface TableItem { id: string; branchId: string; number: number; label?: string | null; status: string }
export interface WifiPackage { id: string; name: string; durationMinutes: number; speedMbps?: number | null; price: number; status: string }
export interface IssuedWifi {
  packageId: string; packageName: string; durationMinutes: number; speedMbps?: number | null;
  orderNumber: number; orderReference: string; issuedAt?: string | null; code?: string | null; status: string;
}
export interface AttendanceItem {
  id: string; staffId: string; staffName: string; branchId: string; branchName: string;
  checkInAt: string; checkOutAt?: string | null; source: string;
}
export interface PrintJob { id: string; documentType: string; sourceType: string; sourceId: string; status: string; createdAt: string }

/** Rejection reasons shown to the guest (UI copy; backend only requires `reason: string`). */
export const REJECTION_REASONS = [
  { en: "Kitchen is overloaded right now", ar: "المطبخ مضغوط حاليًا" },
  { en: "An item is unavailable", ar: "أحد الأصناف غير متاح" },
  { en: "We are about to close", ar: "على وشك الإغلاق" },
] as const;

const qs = (o: Record<string, string | number | boolean | undefined>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== "") p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : "";
};

export const staffApi = {
  me: () => tapi<TenantMe>("/me"),
  cafeProfile: () => tapi<{ cafeName: string }>("/cafe-profile"),
  branches: () => pageAll<Branch>((page) => tapi(`/branches${qs({ Page: page, PageSize: 100, Status: "Active" })}`)),
  // Newest first live; stop once a page ends before today (UI is today-only).
  orders: (branchId: string) => pageAll<OrderFeedItem>(
    (page) => tapi(`/orders${qs({ BranchId: branchId, Page: page, PageSize: 100 })}`),
    (items) => beforeToday(items[items.length - 1]?.submittedAt)),
  order: (id: string) => tapi<OrderFeedItem>(`/orders/${id}`),
  accept: (id: string) => tapi(`/orders/${id}/accept`, { method: "POST" }),
  reject: (id: string, reason: string) => tapi(`/orders/${id}/reject`, { method: "POST", body: { reason } }),
  bills: (branchId: string, status: "Open" | "Closed") => pageAll<BillListItem>(
    (page) => tapi(`/bills${qs({ BranchId: branchId, Status: status, Page: page, PageSize: 100 })}`),
    // Closed bills are shown for today only; open bills are all fetched.
    status === "Closed" ? (items) => beforeToday(items[items.length - 1]?.closedAt ?? items[items.length - 1]?.openedAt) : undefined),
  bill: (id: string) => tapi<BillDetail>(`/bills/${id}`),
  billReceipt: (id: string) => tapi<ReceiptDetail>(`/bills/${id}/receipt`),
  recordCash: (billId: string, amount: number, orderId?: string) =>
    tapi(`/bills/${billId}/payments/cash`, { method: "POST", headers: { "Idempotency-Key": idem() }, body: { amount, orderId: orderId ?? null } }),
  closeBill: (billId: string, reason?: string) => tapi<BillDetail>(`/bills/${billId}/close`, { method: "POST", body: { reason: reason ?? null } }),
  payments: (branchId: string, billId?: string, status?: string) => pageAll<PaymentItem>(
    (page) => tapi(`/payments${qs({ BranchId: branchId, BillId: billId, Status: status, Page: page, PageSize: 100 })}`)),
  confirmPayment: (id: string, amount?: number) => tapi(`/payments/${id}/confirm`, { method: "POST", body: { amount: amount ?? null } }),
  rejectPayment: (id: string, reason?: string) => tapi(`/payments/${id}/reject`, { method: "POST", body: { reason: reason ?? null } }),
  tables: (branchId: string) => pageAll<TableItem>((page) => tapi(`/branches/${branchId}/tables${qs({ Page: page, PageSize: 100, Status: "Active" })}`)),
  categories: () => pageAll<{ id: string; name: string; sortOrder: number; parentId?: string | null; children?: { id: string; name: string; sortOrder: number; parentId?: string | null }[] }>(
    (page) => tapi(`/menu/categories${qs({ Page: page, PageSize: 100 })}`)),
  products: () => pageAll<{ id: string; name: string; categoryId: string; defaultSizePrice?: number | null; status: string }>(
    (page) => tapi(`/menu/products${qs({ Page: page, PageSize: 100, Status: "Active" })}`)),
  product: (id: string) => tapi<ProductDetail>(`/menu/products/${id}`),
  availability: (branchId: string) => pageAll<{ productId: string; available: boolean }>(
    (page) => tapi(`/branches/${branchId}/menu/availability/products${qs({ Page: page, PageSize: 100 })}`)),
  wifiSettings: () => tapi<{ policy: string }>(`/wifi/settings`),
  wifiPackages: () => pageAll<WifiPackage>((page) => tapi(`/wifi/packages${qs({ Page: page, PageSize: 100, Status: "Active" })}`)),
  wifiIssued: (branchId: string) => pageAll<IssuedWifi>((page) => tapi(`/wifi/issued${qs({ BranchId: branchId, Page: page, PageSize: 100 })}`)),
  assistedOrder: (body: unknown, key: string) =>
    tapi<{ orderNumber: number; publicReference: string; status: string; totalAmount: number }>("/orders/assisted", {
      method: "POST", headers: { "Idempotency-Key": key }, body,
    }),
  stations: (branchId: string) => pageAll<{ id: string; name: string; status: string }>(
    (page) => tapi(`/branches/${branchId}/stations${qs({ Page: page, PageSize: 100, Status: "Active" })}`)),
  attendance: (branchId: string, staffId?: string) => pageAll<AttendanceItem>(
    (page) => tapi(`/attendance${qs({ BranchId: branchId, StaffId: staffId, Page: page, PageSize: 100 })}`)),
  attendanceSettings: () => tapi<{ mode: string; concurrencyToken: string }>("/attendance/settings"),
  attendanceQr: (branchId: string) =>
    tapi<{ branchId: string; token: string; validFrom: string; validTo: string }>(`/attendance/branches/${branchId}/qr`, { method: "POST" }),
  attendanceScan: (token: string) =>
    tapi<{ recordId: string; status: string; branchId: string; at: string }>("/attendance/scan", { method: "POST", body: { token } }),
  // Live + OpenAPI: plain PrintJob[] array (no paging params on this endpoint).
  printJobs: async (branchId: string): Promise<PrintJob[]> => {
    const data = await tapi<PrintJob[] | Page<PrintJob>>(`/branches/${branchId}/print-jobs`);
    return Array.isArray(data) ? data : data.items ?? [];
  },
  requeuePrintJob: (branchId: string, jobId: string) => tapi(`/branches/${branchId}/print-jobs/${jobId}/requeue`, { method: "POST" }),
};
export interface ProductDetail {
  id: string; categoryId: string; name: string; description?: string | null; preparationMinutes?: number | null;
  sizes: { id: string; name: string; price: number; isDefault: boolean; status: string }[];
  addons: { id: string; name: string; price: number; status: string }[];
  tags: { id: string; tag: string; status: string }[];
}

/** Polling stands in for realtime until the backend push channel lands (Samir decision 2). */
export const POLL_MS = 5000;

export function useMe() {
  return useQuery({ queryKey: ["staff", "me"], queryFn: staffApi.me, initialData: () => (getSession()?.me as TenantMe | undefined) ?? undefined, staleTime: 60_000 });
}
export function useOrders(branchId: string | undefined) {
  return useQuery({
    queryKey: ["staff", "orders", branchId], enabled: !!branchId, refetchInterval: POLL_MS,
    queryFn: () => staffApi.orders(branchId!),
  });
}
export function useInvalidateStaff() {
  const qc = useQueryClient();
  return () => { void qc.invalidateQueries({ queryKey: ["staff"] }); };
}
export const isToday = (iso: string) => {
  const d = new Date(iso); const n = new Date();
  return d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate();
};
