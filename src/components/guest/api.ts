// Guest (QR table) ↔ real backend wiring.
// GUEST URL FORMAT:
//   /t/{slug}?v={qrCode}            menu
//   /t/{slug}/order/{publicReference}?v={qrCode}
//   /t/{slug}/q/{qrCode}            backend-printed QR path; alias route
//                                   redirects to /t/{slug}?v={qrCode}
// i.e. the existing /t/$tableId route param carries the tenant slug and the
// existing ?v= search carries the table QR code from
// GET /t/{slug}/api/v1/branches/{branchId}/tables/{tableId}/qr (path/url fields
// must be generated in this format by the backend/owner QR printing).
import { useQuery } from "@tanstack/react-query";
import { api, tpath, ApiError } from "@/lib/api/client";
import type { BasketLine, MenuProduct } from "@/components/menu/Customizer";
import { pageAll, type Page, type ReceiptDetail } from "@/components/staff/api";

export const num = (v: number | string | null | undefined) => Number(v ?? 0);
// Idempotency-Key charset is [A-Za-z0-9_-] (8–64); fallback avoids ".".
export const idem = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `idem-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e9).toString(36)}`;

export interface GuestLink { slug: string; code: string }
export const parseGuestLink = (tableIdParam: string, v: string | undefined): GuestLink | null =>
  tableIdParam && v ? { slug: tableIdParam, code: v } : null;

const gapi = <T = unknown>(slug: string, rest: string, opts: Parameters<typeof api>[1] = {}) =>
  api<T>(tpath(rest, slug), { auth: false, ...opts });

export interface GuestContext {
  cafeName: string; branchId: string; branchName: string; tableId: string; tableNumber: number;
  branding: { name: string; logoMediaReference?: string | null; primaryColor?: string | null; secondaryColor?: string | null; accentColor?: string | null; contactPhone?: string | null };
}
export interface GuestMenuItem {
  id: string; name: string; description?: string | null; kind: string; caffeine: boolean;
  preparationMinutes?: number | null; categoryId: string; categoryName: string;
  parentCategoryId?: string | null; parentCategoryName?: string | null;
  sizes: { id: string; name: string; price: number; isDefault: boolean }[];
  addons: { id: string; name: string; price: number }[]; tags: string[];
}
export const toMenuProduct = (m: GuestMenuItem): MenuProduct => ({
  id: m.id, name: m.name, description: m.description, categoryId: m.categoryId, categoryName: m.categoryName,
  parentCategoryId: m.parentCategoryId, parentCategoryName: m.parentCategoryName,
  prepMinutes: m.preparationMinutes, tags: m.tags ?? [], sizes: m.sizes ?? [], addons: m.addons ?? [],
});
export interface GuestOrderStatus {
  orderNumber: number; status: string; rejectionReason?: string | null; tableNumber?: number | null;
  serviceType: string; submittedAt: string; responseDeadline: string; totalAmount: number;
  items: { productName: string; sizeName: string; quantity: number; addonNames: string[];
    wifiDurationMinutes?: number | null; wifiSpeedMbps?: number | null; wifiCode?: string | null; wifiCodePending?: boolean }[];
  billReference?: string | null;
}
export interface GuestWifi {
  policy: string;
  network: { ssid: string; security: string; password?: string | null } | null;
  // NOTE: packages have no id in the API, so a package cannot be ordered yet.
  packages: { name: string; durationMinutes: number; speedMbps?: number | null; dataMode: string; quotaMb?: number | null; price: number }[];
}

export const guestApi = {
  context: (l: GuestLink) => gapi<GuestContext>(l.slug, `/guest/qr/${encodeURIComponent(l.code)}`),
  // PageSize cap is 100 live (200 → 400); page through so >100 items load.
  menu: (l: GuestLink) => pageAll<GuestMenuItem>((page) =>
    gapi<Page<GuestMenuItem>>(l.slug, `/guest/qr/${encodeURIComponent(l.code)}/menu?Page=${page}&PageSize=100`)),
  banners: (l: GuestLink) => gapi<{ title: string; text: string; imagePath: string }[]>(l.slug, `/guest/qr/${encodeURIComponent(l.code)}/banners`),
  discovery: (l: GuestLink, query: string) =>
    gapi<{ source: string; items: { id: string; name: string; priceFrom?: number | null; priceTo?: number | null; reason?: string | null }[] }>(
      l.slug, `/guest/qr/${encodeURIComponent(l.code)}/discovery`, { method: "POST", body: { query } }),
  paymentOptions: (l: GuestLink) =>
    gapi<{ onlineEnabled: boolean; methodLabel: string; paymentLink?: string | null; paymentAddress?: string | null; displayName?: string | null }>(
      l.slug, `/guest/qr/${encodeURIComponent(l.code)}/payment-options`),
  // Backend currently 404s here for valid QR codes (GuestQr.NotFound) while
  // qr/menu/banners succeed — degrade to "no wifi info" instead of an error.
  wifi: async (l: GuestLink): Promise<GuestWifi | null> => {
    try { return await gapi<GuestWifi>(l.slug, `/guest/wifi/${encodeURIComponent(l.code)}`); }
    catch (e) { if (e instanceof ApiError && e.status === 404) return null; throw e; }
  },
  submitOrder: (l: GuestLink, body: unknown, key: string, deviceId: string) =>
    gapi<{ orderNumber: number; publicReference: string; status: string; totalAmount: number; responseDeadline: string }>(
      l.slug, "/guest/orders", { method: "POST", headers: { "Idempotency-Key": key, "X-Guest-Device": deviceId }, body }),
  order: (slug: string, ref: string) => gapi<GuestOrderStatus>(slug, `/guest/orders/${encodeURIComponent(ref)}`),
  billPayments: (slug: string, billRef: string) =>
    gapi<{ paymentId: string; method: string; amount: number; confirmedAt: string }[]>(slug, `/guest/bills/${encodeURIComponent(billRef)}/payments`),
  receipt: (slug: string, billRef: string) => gapi<ReceiptDetail>(slug, `/guest/receipts/${encodeURIComponent(billRef)}`),
  paymentProof: (slug: string, billRef: string, form: FormData) =>
    gapi<{ paymentId: string; status: string; claimedAmount: number }>(slug, `/guest/bills/${encodeURIComponent(billRef)}/payment-proofs`,
      { method: "POST", headers: { "Idempotency-Key": idem() }, body: form }),
  refundRequest: (slug: string, billRef: string, form: FormData) =>
    gapi<{ publicReference: string; status: string }>(slug, `/guest/bills/${encodeURIComponent(billRef)}/refund-requests`,
      { method: "POST", headers: { "Idempotency-Key": idem() }, body: form }),
  refundStatus: (slug: string, ref: string) =>
    gapi<{ publicReference: string; status: string; resolutionNote?: string | null }>(slug, `/guest/refund-requests/${encodeURIComponent(ref)}`),
};

export function useGuestContext(link: GuestLink | null) {
  return useQuery({
    queryKey: ["guest", "ctx", link?.slug, link?.code], enabled: !!link, staleTime: 60_000, retry: false,
    queryFn: () => guestApi.context(link!),
  });
}

// ---- client-side basket + my-orders (localStorage, per slug+code) ----
const store = {
  get<T>(k: string, fallback: T): T { try { const r = localStorage.getItem(k); return r ? (JSON.parse(r) as T) : fallback; } catch { return fallback; } },
  set(k: string, v: unknown) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } },
};
export interface GuestBasket { lines: BasketLine[]; wifiName: string | null; guestName: string }
const basketKey = (l: GuestLink) => `cafehub_guest_basket:${l.slug}:${l.code}`;
export const loadBasket = (l: GuestLink): GuestBasket => store.get(basketKey(l), { lines: [], wifiName: null, guestName: "" });
export const saveBasket = (l: GuestLink, b: GuestBasket) => store.set(basketKey(l), b);

export interface MyOrder { publicReference: string; orderNumber: number; totalAmount: number; submittedAt: string; status: string }
const ordersKey = (l: GuestLink) => `cafehub_guest_orders:${l.slug}:${l.code}`;
export const loadMyOrders = (l: GuestLink): MyOrder[] => store.get(ordersKey(l), []);
export function rememberOrder(l: GuestLink, o: MyOrder) {
  const all = loadMyOrders(l).filter((x) => x.publicReference !== o.publicReference);
  store.set(ordersKey(l), [o, ...all].slice(0, 20));
}
export function deviceId(): string {
  const k = "cafehub_guest_device";
  let v = store.get<string>(k, "");
  if (!v) { v = idem(); store.set(k, v); }
  return v;
}
export const loadRefundRef = (slug: string, billRef: string) => store.get<string>(`cafehub_guest_refund:${slug}:${billRef}`, "");
export const saveRefundRef = (slug: string, billRef: string, ref: string) => store.set(`cafehub_guest_refund:${slug}:${billRef}`, ref);
