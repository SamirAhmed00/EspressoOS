import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Layers, Loader2 } from "lucide-react";
import { PageHeader, Section } from "@/components/app/PageHeader";
import { Field } from "@/components/app/Field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useI18n } from "@/lib/i18n";
import { api } from "@/lib/api/client";
import type { OffsetPage, Plan } from "@/components/onboarding/shared";

export const Route = createFileRoute("/admin/settings")({ component: Settings });

/**
 * No platform-settings endpoint exists yet: the operations form keeps its
 * layout but is disabled with an honest note instead of pretending to save
 * (backend-plan Q-A2). The old demo-configuration panel is replaced by the
 * real plans list (GET /api/v1/admin/plans, read-only here).
 */
function Settings() {
  const { t, money } = useI18n();
  const [email, setEmail] = useState("");
  const plansQ = useQuery({
    queryKey: ["admin-plans"],
    queryFn: () => api<OffsetPage<Plan>>("/api/v1/admin/plans?Page=1&PageSize=100&IncludeTotalCount=true"),
    retry: false,
  });
  const plans = plansQ.data?.items ?? [];
  return (
    <>
      <PageHeader title={t("Platform settings", "إعدادات المنصة")} />
      <div className="grid gap-6 xl:grid-cols-2">
        <Section title={t("Operations", "التشغيل")}>
          <p className="mb-5 rounded-2xl border border-dashed border-secondary/50 bg-warning-soft/60 p-4 text-sm text-warning">
            {t("Platform settings aren't saved by the backend yet — these controls are disabled until that endpoint exists.", "إعدادات المنصة لا تُحفظ في الباك إند بعد — هذه العناصر معطلة حتى يتوفر ذلك الـendpoint.")}
          </p>
          <form className="space-y-5" onSubmit={(e) => e.preventDefault()}>
            <Field label={t("Support email", "بريد الدعم")}><Input dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} disabled /></Field>
            <label className="flex items-center justify-between gap-4 rounded-xl border p-4"><span><span className="block text-sm font-semibold">{t("Queue provisioning on approval", "إضافة للتجهيز عند الاعتماد")}</span><span className="text-xs text-muted-foreground">{t("Approved requests go straight to the provisioning queue.", "الطلبات المعتمدة تذهب مباشرة لقائمة التجهيز.")}</span></span><Switch checked disabled /></label>
            <label className="flex items-center justify-between gap-4 rounded-xl border p-4"><span><span className="block text-sm font-semibold">{t("Maintenance banner", "شريط الصيانة")}</span><span className="text-xs text-muted-foreground">{t("Shows a notice in café workspaces.", "يعرض تنبيهًا في مساحات المقاهي.")}</span></span><Switch disabled /></label>
            <Button type="submit" disabled>{t("Save", "حفظ")}</Button>
          </form>
        </Section>
        <Section title={t("Plans", "الباقات")} icon={Layers}
          description={t("Live plans from the backend. Manage them under Subscriptions.", "الباقات الحقيقية من الباك إند. إدارتها من صفحة الاشتراكات.")}
          actions={<Button asChild variant="ghost" size="sm"><Link to="/admin/subscriptions">{t("Manage", "إدارة")}</Link></Button>}>
          {plansQ.isPending ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />{t("Loading plans…", "جارٍ تحميل الباقات…")}</p>
          ) : plansQ.isError ? (
            <p className="text-sm text-muted-foreground">{t("Couldn't load plans.", "تعذر تحميل الباقات.")}</p>
          ) : plans.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("No plans yet — create one under Subscriptions.", "لا توجد باقات بعد — أنشئ واحدة من صفحة الاشتراكات.")}</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {plans.map((p) => {
                const latest = [...p.versions].sort((a, b) => b.number - a.number)[0];
                return (
                  <li key={p.id} className="flex justify-between gap-3 rounded-xl bg-muted px-4 py-2.5">
                    <span>{p.name} <span className="font-mono text-xs text-muted-foreground" dir="ltr">{p.key}</span></span>
                    <span className="num">{latest ? `${money(Number(latest.price))} ${latest.currency} / ${latest.period}` : t("No version yet", "لا توجد نسخة بعد")}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </Section>
      </div>
    </>
  );
}
