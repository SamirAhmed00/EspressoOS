import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, Loader2, Rocket } from "lucide-react";
import { PageHeader } from "@/components/app/PageHeader";
import { StatusBadge } from "@/components/app/StatusBadge";
import { EmptyState } from "@/components/app/EmptyState";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { api } from "@/lib/api/client";
import type { OffsetPage, OnboardingRequestListItem } from "@/components/onboarding/shared";

export const Route = createFileRoute("/admin/provisioning")({ component: Prov });

/**
 * No provisioning endpoint exists yet (no queue/progress/start/retry), so
 * this page lists real Approved onboarding requests and says progress is
 * unavailable instead of simulating steps (backend-plan item Q-A3).
 */
function Prov() {
  const { t, relative } = useI18n();
  const query = useQuery({
    queryKey: ["admin-onboarding-requests", "approved"],
    queryFn: () => api<OffsetPage<OnboardingRequestListItem>>(
      "/api/v1/admin/onboarding-requests?State=Approved&Page=1&PageSize=100&IncludeTotalCount=true",
    ),
    retry: false,
  });
  const list = [...(query.data?.items ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return (
    <>
      <PageHeader title={t("Provisioning queue", "قائمة التجهيز")} description={t("Approved cafés get an isolated database, migrations and default data. Jobs are idempotent.", "المقاهي المعتمدة تحصل على قاعدة بيانات مستقلة وترحيلات وبيانات افتراضية. المهام آمنة التكرار.")} />
      <p className="mb-4 rounded-2xl border border-dashed border-secondary/50 bg-warning-soft/60 p-4 text-sm text-warning">
        {t("Step-by-step provisioning progress, start and retry aren't exposed by the backend yet. Approved requests are listed below; their workspace state can be checked from the tenant record.", "تقدم خطوات التجهيز والبدء وإعادة المحاولة غير متاحة من الباك إند بعد. الطلبات المعتمدة مدرجة بالأسفل؛ ويمكن التحقق من حالة مساحتها من سجل المستأجر.")}
      </p>
      {query.isPending ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />{t("Loading…", "جارٍ التحميل…")}</p>
      ) : query.isError ? (
        <EmptyState icon={AlertTriangle} title={t("Couldn't load provisioning queue", "تعذر تحميل قائمة التجهيز")}
          description={query.error instanceof Error ? query.error.message : t("Please try again.", "حاول مجددًا.")}
          action={<Button onClick={() => void query.refetch()}>{t("Try again", "حاول مجددًا")}</Button>} />
      ) : list.length === 0 ? (
        <EmptyState icon={Rocket} title={t("Nothing to provision", "لا يوجد ما يُجهز")} description={t("Approve an onboarding request to queue provisioning.", "اعتمد طلب انضمام لإضافته لقائمة التجهيز.")} />
      ) : (
        <ul className="space-y-4">
          {list.map((r) => (
            <li key={r.requestId} className="surface-card row-in p-5">
              <div className="flex flex-wrap items-center gap-3">
                <div className="min-w-0 flex-1">
                  <Link to="/admin/requests/$id" params={{ id: r.requestId }} className="font-bold hover:text-secondary">{r.cafeName}</Link>
                  <p className="text-xs text-muted-foreground">{r.ownerFullName} · {r.tenantSlug} · {t("Submitted", "قُدم")} {relative(r.createdAt)}</p>
                </div>
                <StatusBadge status="approved" />
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
