/**
 * Shared public/onboarding + admin constants and API shapes.
 *
 * Plan copy below is marketing copy kept from the previous frontend: the
 * backend has no public plans endpoint yet (only GET /api/v1/admin/plans),
 * so prices/entitlements here are NOT read from the backend and the final
 * plan/price is confirmed during registration review. See
 * cafehub-audit/report-public-admin.md (open questions Q-P1/Q-P2).
 * `planVersionId` must be filled from the admin plans list (or entered
 * manually on the get-started form) until a public catalog exists, because
 * POST /api/v1/onboarding/requests requires a planVersionId (uuid).
 */
import type { Localized } from "@/lib/i18n";

const l = (en: string, ar: string): Localized => ({ en, ar });

export interface PublicPlan {
  id: string;
  name: Localized;
  tagline: Localized;
  monthlyPrice: number;
  popular?: boolean;
  entitlements: Localized[];
  /** Backend PlanVersionResponse.planVersionId for this plan, if configured. */
  planVersionId: string;
}

export const PUBLIC_PLANS: PublicPlan[] = [
  {
    id: "plan_essential",
    name: l("Essential", "أساسي"),
    tagline: l("For a single café getting started", "لكافيه واحد لسه بيبدأ"),
    monthlyPrice: 950,
    planVersionId: "",
    entitlements: [
      l("QR table ordering", "الطلب بالـQR من الترابيزة"),
      l("Menu, variants & add-ons", "المنيو والأحجام والإضافات"),
      l("Order feed & staff stations", "متابعة الطلبات وأماكن التحضير"),
      l("Cash, Online & Hybrid bills", "فواتير كاش وأونلاين أو الاتنين"),
      l("Operational inventory & alerts", "المخزن والتنبيهات"),
    ],
  },
  {
    id: "plan_growth",
    name: l("Growth", "نمو"),
    tagline: l("For busy cafés with paid WiFi", "للكافيهات الزحمة واللي عايزة واي فاي مدفوع"),
    monthlyPrice: 1850,
    popular: true,
    planVersionId: "",
    entitlements: [
      l("Everything in Essential", "كل اللي في الأساسي"),
      l("Paid WiFi packages & tokens", "باقات واي فاي مدفوعة بأكواد"),
      l("Sales, order & product reports", "تقارير المبيعات والطلبات والمنتجات"),
      l("Staff attendance QR", "حضور الموظفين بالـQR"),
      l("AI business insight cards", "نصايح ذكية لشغلك"),
    ],
  },
  {
    id: "plan_pro",
    name: l("Pro", "احترافي"),
    tagline: l("For multi-branch café groups", "للكافيهات اللي ليها كذا فرع"),
    monthlyPrice: 3400,
    planVersionId: "",
    entitlements: [
      l("Everything in Growth", "كل اللي في النمو"),
      l("Branch comparison analytics", "مقارنة شغل الفروع"),
      l("OCR menu import", "تنزيل المنيو من صورة"),
      l("AI product discovery for guests", "مساعد يقترح على الزبون يطلب إيه"),
      l("Priority onboarding support", "دعم سريع وانت بتبدأ"),
    ],
  },
];

export const YEARLY_DISCOUNT = 0.2;

export function planPrice(planId: string, billing: "monthly" | "yearly") {
  const plan = PUBLIC_PLANS.find((p) => p.id === planId) ?? PUBLIC_PLANS[0];
  return billing === "yearly"
    ? Math.round(plan.monthlyPrice * 12 * (1 - YEARLY_DISCOUNT))
    : plan.monthlyPrice;
}

/** Manual payment methods (no payment provider yet — manual entry only). */
export const PAYMENT_METHODS = [
  { id: "card", label: l("Bank card", "بطاقة بنكية") },
  { id: "wallet", label: l("Mobile wallet", "محفظة إلكترونية") },
  { id: "instapay", label: l("InstaPay", "إنستاباي") },
] as const;

export const REJECTION_REASONS: Localized[] = [
  l("Business information could not be verified", "تعذر التحقق من بيانات النشاط"),
  l("Duplicate registration for an existing café", "تسجيل مكرر لمقهى موجود"),
  l("Outside the supported service area", "خارج نطاق الخدمة الحالي"),
];

export const isEgyptMobile = (v: string) =>
  /^(?:\+?20|0)1[0125]\d{8}$/.test(v.replace(/[\s-]/g, ""));

export const isUuid = (v: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v.trim());

/* ---- API shapes (verified against OpenAPI v1.json) ---- */

export interface OffsetPage<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalCount: number | null;
  hasNextPage: boolean;
}

/** OnboardingRequestStatus enum values. */
export type OnboardingState =
  | "AwaitingPayment"
  | "PaymentFailed"
  | "PaidAwaitingReview"
  | "Approved"
  | "Rejected"
  | "Cancelled"
  | (string & {});

export interface OnboardingRequestListItem {
  requestId: string;
  state: OnboardingState;
  ownerEmail: string;
  ownerFullName: string;
  cafeName: string;
  tenantSlug: string;
  planVersionId: string;
  createdAt: string;
}

export interface OnboardingRequestDetail extends OnboardingRequestListItem {
  ownerPhoneNumber: string | null;
  planKey: string;
  planVersionNumber: number;
  paymentStatus: string | null;
  paidAt: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  rejectionReason: string | null;
}

/** Public status vocabulary of GET /onboarding/requests/{id}/status. */
export type PublicOnboardingStatus =
  | "registered"
  | "awaiting_review"
  | "approved"
  | "provisioning"
  | "ready"
  | "rejected"
  | "failed";

export interface PlanVersion {
  planVersionId: string;
  number: number;
  price: number;
  currency: string;
  period: string;
  entitlements: { key: string; value: string }[];
  createdAt: string;
  updatedAt: string;
}

export interface Plan {
  id: string;
  key: string;
  name: string;
  isSelectable: boolean;
  versions: PlanVersion[];
  createdAt: string;
  updatedAt: string;
}

export interface AdminNotification {
  id: string;
  kind: string;
  tenantId: string;
  dedupeKey: string;
  state: "Pending" | "Sent" | "Failed" | "Abandoned" | (string & {});
  attempts: number;
  lastErrorCode: string | null;
  nextRetryAt: string | null;
  sentAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SubscriptionOverview {
  subscriptionId: string;
  tenantId: string | null;
  tenantStatus: string;
  status: string;
  planVersionId: string | null;
  planCode: string | null;
  planName: string | null;
  planVersionNumber: number | null;
  price: number | null;
  currencyCode: string | null;
  periodNumber: number | null;
  periodStatus: string | null;
  startsAt: string | null;
  endsAt: string | null;
}

export interface SubscriptionHistoryItem {
  id: string;
  fromStatus: string | null;
  toStatus: string;
  planVersionId: string | null;
  periodNumber: number | null;
  actorReference: string | null;
  reason: string | null;
  occurredAt: string;
}

/** Map a backend onboarding state to a StatusBadge key. */
export function stateBadge(state: string): string {
  switch (state) {
    case "AwaitingPayment": return "awaiting_payment";
    case "PaymentFailed": return "failed";
    case "PaidAwaitingReview": return "awaiting_review";
    case "Approved": return "approved";
    case "Rejected": return "rejected";
    case "Cancelled": return "cancelled";
    default: return state;
  }
}

/** Payment badge derived from the request state (no payment list in API). */
export function paymentBadge(state: string, paymentStatus?: string | null): string {
  const ps = (paymentStatus ?? "").toLowerCase();
  if (ps.includes("paid") || ps.includes("success") || ps.includes("confirm")) return "paid";
  if (ps.includes("fail") || ps.includes("declin")) return "failed";
  if (ps.includes("refund")) return "refunded";
  switch (state) {
    case "PaidAwaitingReview":
    case "Approved": return "paid";
    case "PaymentFailed": return "failed";
    case "Rejected": return "rejected";
    case "Cancelled": return "cancelled";
    default: return "pay_pending";
  }
}

export const shortId = (id: string) => id.slice(0, 8).toUpperCase();
