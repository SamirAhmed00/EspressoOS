import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CreditCard, Layers, Loader2, Plus, Wallet } from "lucide-react";
import { toast } from "sonner";
import { PageHeader, Section } from "@/components/app/PageHeader";
import { StatCard } from "@/components/app/StatCard";
import { StatusBadge } from "@/components/app/StatusBadge";
import { EmptyState } from "@/components/app/EmptyState";
import { Field } from "@/components/app/Field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useI18n } from "@/lib/i18n";
import { api } from "@/lib/api/client";
import type { OffsetPage, Plan } from "@/components/onboarding/shared";

export const Route = createFileRoute("/admin/subscriptions")({ component: Subs });

/**
 * Platform-wide subscription payments have no endpoint yet (per-tenant only),
 * so that part is an honest unavailable state. Plans management — which had
 * backend endpoints but no UI — lives here in the same style:
 * GET/POST /api/v1/admin/plans, POST /api/v1/admin/plans/{planId}/versions.
 * (A separate /admin/plans route would need the generated route tree, which
 * is shared; this section can move there later.)
 */
function Subs() {
  const { t, money, num } = useI18n();
  const queryClient = useQueryClient();
  const plansQ = useQuery({
    queryKey: ["admin-plans"],
    queryFn: () => api<OffsetPage<Plan>>("/api/v1/admin/plans?Page=1&PageSize=100&IncludeTotalCount=true"),
    retry: false,
  });
  const plans = plansQ.data?.items ?? [];
  const selectable = plans.filter((p) => p.isSelectable).length;
  const versions = plans.reduce((s, p) => s + p.versions.length, 0);

  const [newPlan, setNewPlan] = useState({ key: "", name: "", isSelectable: true });
  const [planErr, setPlanErr] = useState("");
  const [versionFor, setVersionFor] = useState<string | null>(null);
  const [ver, setVer] = useState({ price: "", currency: "EGP", period: "", entitlements: "" });
  const [verErr, setVerErr] = useState("");

  const invalidate = () => void queryClient.invalidateQueries({ queryKey: ["admin-plans"] });

  const createPlan = useMutation({
    mutationFn: () => api<Plan>("/api/v1/admin/plans", {
      method: "POST",
      body: { key: newPlan.key.trim(), name: newPlan.name.trim(), isSelectable: newPlan.isSelectable },
    }),
    onSuccess: () => {
      toast.success(t("Plan created", "تم إنشاء الباقة"));
      setNewPlan({ key: "", name: "", isSelectable: true });
      invalidate();
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : t("Couldn't create the plan.", "تعذر إنشاء الباقة.")),
  });

  const createVersion = useMutation({
    mutationFn: (planId: string) => api<Plan>(`/api/v1/admin/plans/${encodeURIComponent(planId)}/versions`, {
      method: "POST",
      body: {
        planId,
        price: Number(ver.price),
        currency: ver.currency.trim(),
        period: ver.period.trim(),
        entitlements: ver.entitlements.split("\n").map((line) => line.trim()).filter(Boolean).map((line) => {
          const i = line.indexOf("=");
          return i === -1 ? { key: line, value: "" } : { key: line.slice(0, i).trim(), value: line.slice(i + 1).trim() };
        }),
      },
    }),
    onSuccess: () => {
      toast.success(t("Plan version added", "تمت إضافة نسخة الباقة"));
      setVersionFor(null);
      setVer({ price: "", currency: "EGP", period: "", entitlements: "" });
      invalidate();
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : t("Couldn't add the version.", "تعذر إضافة النسخة.")),
  });

  return (
    <>
      <PageHeader title={t("Subscriptions", "الاشتراكات")} description={t("Platform subscription payments are kept separate from café bill payments.", "مدفوعات اشتراك المنصة منفصلة عن مدفوعات فواتير المقاهي.")} />
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard icon={Layers} label={t("Plans", "الباقات")} value={plans.length} format={(n) => num(n)} tone="dark" />
        <StatCard icon={CreditCard} label={t("Selectable plans", "باقات قابلة للاختيار")} value={selectable} format={(n) => num(n)} />
        <StatCard icon={Wallet} label={t("Plan versions", "نسخ الباقات")} value={versions} format={(n) => num(n)} />
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Section title={t("Plans", "الباقات")} description={t("Plan versions are what cafés register with — copy a version ID for onboarding.", "نسخ الباقات هي ما تسجل به المقاهي — انسخ معرّف النسخة للتسجيل.")}>
          {plansQ.isPending ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />{t("Loading plans…", "جارٍ تحميل الباقات…")}</p>
          ) : plansQ.isError ? (
            <EmptyState icon={AlertTriangle} title={t("Couldn't load plans", "تعذر تحميل الباقات")}
              description={plansQ.error instanceof Error ? plansQ.error.message : t("Please try again.", "حاول مجددًا.")}
              action={<Button onClick={() => void plansQ.refetch()}>{t("Try again", "حاول مجددًا")}</Button>} />
          ) : plans.length === 0 ? (
            <EmptyState icon={Layers} title={t("No plans yet", "لا توجد باقات بعد")} description={t("Create the first plan below.", "أنشئ أول باقة بالأسفل.")} />
          ) : (
            <ul className="space-y-3">
              {plans.map((pl) => {
                const latest = [...pl.versions].sort((a, b) => b.number - a.number)[0];
                return (
                  <li key={pl.id} className="rounded-xl bg-muted px-4 py-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold">{pl.name} <span className="font-mono text-xs text-muted-foreground" dir="ltr">{pl.key}</span></span>
                      <StatusBadge status={pl.isSelectable ? "active" : "inactive"} label={pl.isSelectable ? t("Selectable", "قابلة للاختيار") : t("Hidden", "مخفية")} />
                    </div>
                    {latest ? (
                      <p className="num mt-1 text-sm text-muted-foreground">
                        v{latest.number} · {money(Number(latest.price))} {latest.currency} / {latest.period}
                        <span className="block font-mono text-xs" dir="ltr">{latest.planVersionId}</span>
                      </p>
                    ) : (
                      <p className="mt-1 text-sm text-muted-foreground">{t("No versions yet — add one so cafés can register.", "لا توجد نسخ بعد — أضف نسخة لتتمكن المقاهي من التسجيل.")}</p>
                    )}
                    {versionFor === pl.id ? (
                      <form className="mt-3 space-y-3" onSubmit={(e) => {
                        e.preventDefault();
                        if (!(Number(ver.price) > 0) || !ver.currency.trim() || !ver.period.trim()) {
                          setVerErr(t("Enter a price, currency and period.", "أدخل السعر والعملة والفترة."));
                          return;
                        }
                        setVerErr("");
                        createVersion.mutate(pl.id);
                      }}>
                        <div className="grid gap-3 sm:grid-cols-3">
                          <Field label={t("Price", "السعر")} htmlFor={`price-${pl.id}`} required>
                            <Input id={`price-${pl.id}`} type="number" min={0} step="any" dir="ltr" value={ver.price} onChange={(e) => setVer({ ...ver, price: e.target.value })} />
                          </Field>
                          <Field label={t("Currency", "العملة")} htmlFor={`currency-${pl.id}`} required>
                            <Input id={`currency-${pl.id}`} dir="ltr" value={ver.currency} onChange={(e) => setVer({ ...ver, currency: e.target.value })} />
                          </Field>
                          <Field label={t("Period", "الفترة")} htmlFor={`period-${pl.id}`} required>
                            <Input id={`period-${pl.id}`} dir="ltr" placeholder="Monthly" value={ver.period} onChange={(e) => setVer({ ...ver, period: e.target.value })} />
                          </Field>
                        </div>
                        <Field label={t("Entitlements (key=value, one per line)", "المزايا (key=value، واحدة في كل سطر)")} htmlFor={`ent-${pl.id}`} error={verErr}>
                          <Textarea id={`ent-${pl.id}`} dir="ltr" rows={3} value={ver.entitlements} onChange={(e) => setVer({ ...ver, entitlements: e.target.value })} />
                        </Field>
                        <div className="flex gap-2">
                          <Button type="submit" size="sm" disabled={createVersion.isPending}>
                            {createVersion.isPending ? <Loader2 className="animate-spin" /> : <Plus />}{t("Add version", "إضافة نسخة")}
                          </Button>
                          <Button type="button" size="sm" variant="ghost" onClick={() => setVersionFor(null)}>{t("Cancel", "إلغاء")}</Button>
                        </div>
                      </form>
                    ) : (
                      <Button size="sm" variant="outline" className="mt-3" onClick={() => { setVersionFor(pl.id); setVerErr(""); }}>
                        <Plus />{t("Add version", "إضافة نسخة")}
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          <form className="mt-5 space-y-3 border-t border-border pt-5" onSubmit={(e) => {
            e.preventDefault();
            if (!newPlan.key.trim() || !newPlan.name.trim()) {
              setPlanErr(t("Enter a plan key and name.", "أدخل مفتاح الباقة واسمها."));
              return;
            }
            setPlanErr("");
            createPlan.mutate();
          }}>
            <p className="text-sm font-semibold">{t("New plan", "باقة جديدة")}</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t("Key", "المفتاح")} htmlFor="plan-key" required>
                <Input id="plan-key" dir="ltr" placeholder="growth" value={newPlan.key} onChange={(e) => setNewPlan({ ...newPlan, key: e.target.value })} />
              </Field>
              <Field label={t("Name", "الاسم")} htmlFor="plan-name" error={planErr} required>
                <Input id="plan-name" value={newPlan.name} onChange={(e) => setNewPlan({ ...newPlan, name: e.target.value })} />
              </Field>
            </div>
            <label className="flex items-center justify-between gap-4 rounded-xl border p-4">
              <span><span className="block text-sm font-semibold">{t("Selectable", "قابلة للاختيار")}</span>
                <span className="text-xs text-muted-foreground">{t("Cafés can choose this plan when registering.", "يمكن للمقاهي اختيار هذه الباقة عند التسجيل.")}</span></span>
              <Switch checked={newPlan.isSelectable} onCheckedChange={(v) => setNewPlan({ ...newPlan, isSelectable: v })} />
            </label>
            <Button type="submit" disabled={createPlan.isPending}>
              {createPlan.isPending ? <Loader2 className="animate-spin" /> : <Plus />}{t("Create plan", "إنشاء باقة")}
            </Button>
          </form>
        </Section>
        <Section className="xl:col-span-2" title={t("Payment history", "سجل المدفوعات")}>
          <EmptyState icon={CreditCard} title={t("Not available yet", "غير متاح بعد")}
            description={t("The backend only exposes subscription data per tenant — there's no platform-wide payment list, collected total or past-due list yet. Open a tenant record to see its subscription and history.", "الباك إند يعرض بيانات الاشتراك لكل مستأجر فقط — لا توجد قائمة مدفوعات شاملة أو إجمالي محصّل أو قائمة متأخرات بعد. افتح سجل مستأجر لرؤية اشتراكه وسجله.")} />
        </Section>
      </div>
    </>
  );
}
