import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, ArrowLeft, Ban, Loader2 } from "lucide-react";
import { PageHeader, Section } from "@/components/app/PageHeader";
import { StatusBadge } from "@/components/app/StatusBadge";
import { EmptyState } from "@/components/app/EmptyState";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { api } from "@/lib/api/client";
import {
  shortId,
  type OffsetPage, type SubscriptionHistoryItem, type SubscriptionOverview,
} from "@/components/onboarding/shared";

export const Route = createFileRoute("/admin/tenants/$id")({ component: TenantDetail });

/**
 * Real data: GET /api/v1/admin/tenants/{tenantId}/subscription (+ /history).
 * Tenant profile (name/owner/branches/staff), suspend/reactivate and renewal
 * retry have no admin endpoints yet (backend-plan Q-A1) — shown unavailable,
 * never simulated. The old "open as owner" demo jump is removed.
 */
function TenantDetail() {
  const { id } = Route.useParams();
  const { t, money, date, dateTime } = useI18n();
  const subQ = useQuery({
    queryKey: ["admin-tenant-subscription", id],
    queryFn: () => api<SubscriptionOverview>(`/api/v1/admin/tenants/${encodeURIComponent(id)}/subscription`),
    retry: false,
  });
  const historyQ = useQuery({
    queryKey: ["admin-tenant-subscription-history", id],
    queryFn: () => api<OffsetPage<SubscriptionHistoryItem>>(
      `/api/v1/admin/tenants/${encodeURIComponent(id)}/subscription/history?page=1&pageSize=20&includeTotalCount=true`,
    ),
    retry: false,
  });

  if (subQ.isPending) {
    return <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />{t("Loading tenant…", "جارٍ تحميل المستأجر…")}</p>;
  }
  if (subQ.isError || !subQ.data) {
    return (
      <>
        <Button asChild variant="ghost" size="sm" className="mb-3 -ms-2"><Link to="/admin/tenants"><ArrowLeft className="flip-rtl" />{t("All tenants", "كل المستأجرين")}</Link></Button>
        <EmptyState icon={AlertTriangle} title={t("Tenant not found", "المستأجر غير موجود")}
          description={subQ.error instanceof Error ? subQ.error.message : t("Please try again.", "حاول مجددًا.")}
          action={<Button onClick={() => void subQ.refetch()}>{t("Try again", "حاول مجددًا")}</Button>} />
      </>
    );
  }

  const sub = subQ.data;
  const history = historyQ.data?.items ?? [];
  const tenantStatus = sub.tenantStatus.toLowerCase();
  const subStatus = sub.status.toLowerCase();

  return (
    <>
      <Button asChild variant="ghost" size="sm" className="mb-3 -ms-2"><Link to="/admin/tenants"><ArrowLeft className="flip-rtl" />{t("All tenants", "كل المستأجرين")}</Link></Button>
      <PageHeader
        title={`${t("Tenant", "مستأجر")} ${shortId(id)}`}
        eyebrow={<div className="flex gap-2"><StatusBadge status={tenantStatus} label={sub.tenantStatus} /><StatusBadge status={subStatus} label={sub.status} /></div>}
        description={t("Tenant profile details aren't exposed by the backend yet — subscription data below is live.", "بيانات ملف المستأجر غير متاحة من الباك إند بعد — بيانات الاشتراك بالأسفل حقيقية.")}
        actions={
          <Button variant="outline" disabled title={t("Suspend/reactivate isn't available in the backend yet", "التعليق/إعادة التفعيل غير متاح في الباك إند بعد")}>
            <Ban />{tenantStatus === "suspended" ? t("Reactivate", "إعادة تفعيل") : t("Suspend", "تعليق")}
          </Button>
        } />
      <div className="grid gap-6 xl:grid-cols-3">
        <Section className="xl:col-span-2" title={t("Tenant environment", "بيئة المستأجر")}>
          <dl className="grid gap-4 text-sm sm:grid-cols-3">
            <div><dt className="text-xs text-muted-foreground">{t("Tenant ID", "معرف المستأجر")}</dt><dd className="font-mono text-xs" dir="ltr">{id}</dd></div>
            <div><dt className="text-xs text-muted-foreground">{t("Subscription ID", "معرف الاشتراك")}</dt><dd className="font-mono text-xs" dir="ltr">{sub.subscriptionId}</dd></div>
            <div><dt className="text-xs text-muted-foreground">{t("Tenant status", "حالة المستأجر")}</dt><dd className="font-semibold">{sub.tenantStatus}</dd></div>
            <div><dt className="text-xs text-muted-foreground">{t("Period", "الفترة")}</dt><dd className="num font-semibold">{sub.periodNumber ?? "—"}{sub.periodStatus ? ` · ${sub.periodStatus}` : ""}</dd></div>
            <div><dt className="text-xs text-muted-foreground">{t("Period starts", "بداية الفترة")}</dt><dd className="font-semibold">{sub.startsAt ? date(sub.startsAt) : "—"}</dd></div>
            <div><dt className="text-xs text-muted-foreground">{t("Period ends", "نهاية الفترة")}</dt><dd className="font-semibold">{sub.endsAt ? date(sub.endsAt) : "—"}</dd></div>
          </dl>
          <p className="mt-4 text-xs text-muted-foreground">{t("Platform admins see registry and subscription data only — not the café's private orders or customers. Branch, menu and staff counts aren't exposed yet.", "مدير المنصة يرى بيانات السجل والاشتراك فقط — وليس طلبات المقهى الخاصة. أعداد الفروع والأصناف والموظفين غير متاحة بعد.")}</p>
        </Section>
        <Section title={t("Subscription", "الاشتراك")}>
          <p className="font-bold">{sub.planName ?? sub.planCode ?? "—"}{sub.planVersionNumber != null ? ` · v${sub.planVersionNumber}` : ""}</p>
          <p className="num text-2xl font-bold">{sub.price != null ? money(sub.price) : "—"}{sub.currencyCode ? <span className="ms-1 text-sm font-semibold text-muted-foreground">{sub.currencyCode}</span> : null}</p>
          <p className="mt-1 text-xs text-muted-foreground">{t("Renews / ends", "التجديد / الانتهاء")}: {sub.endsAt ? date(sub.endsAt) : "—"}</p>
          <p className="mt-3 text-xs text-muted-foreground">{t("Renewal retry isn't available for admins in the backend yet.", "إعادة محاولة دفع التجديد غير متاحة للمدير في الباك إند بعد.")}</p>
        </Section>
        <Section className="xl:col-span-3" title={t("Subscription history", "سجل الاشتراك")}>
          {historyQ.isPending ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />{t("Loading…", "جارٍ التحميل…")}</p>
          ) : historyQ.isError ? (
            <p className="text-sm text-muted-foreground">{t("Couldn't load subscription history.", "تعذر تحميل سجل الاشتراك.")}</p>
          ) : history.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("No subscription changes recorded yet.", "لا توجد تغييرات اشتراك مسجلة بعد.")}</p>
          ) : (
            <ul className="divide-y text-sm">
              {history.map((h) => (
                <li key={h.id} className="flex flex-wrap items-center gap-3 py-3">
                  <span className="text-muted-foreground">{dateTime(h.occurredAt)}</span>
                  <span className="font-semibold">{h.fromStatus ? `${h.fromStatus} → ${h.toStatus}` : h.toStatus}</span>
                  {h.periodNumber != null && <span className="num text-muted-foreground">{t("Period", "الفترة")} {h.periodNumber}</span>}
                  {h.reason && <span className="text-muted-foreground">{h.reason}</span>}
                  <span className="ms-auto"><StatusBadge status={h.toStatus.toLowerCase()} label={h.toStatus} /></span>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </>
  );
}
