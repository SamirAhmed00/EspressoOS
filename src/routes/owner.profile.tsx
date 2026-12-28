import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ImagePlus } from "lucide-react";
import { toast } from "sonner";
import { PageHeader, Section } from "@/components/app/PageHeader";
import { Field } from "@/components/app/Field";
import { StatusBadge } from "@/components/app/StatusBadge";
import { QueryState } from "@/components/owner/QueryState";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/lib/i18n";
import { tapi } from "@/lib/api/client";
import {
  n,
  statusKey,
  statusLabel,
  tget,
  tgetOrNull,
  tput,
  useTMutation,
  useTQuery,
  type CafeProfile,
  type Num,
} from "@/components/owner/api";

export const Route = createFileRoute("/owner/profile")({ component: ProfilePage });

interface SubscriptionOverview {
  status: string;
  tenantStatus: string;
  planName?: string | null;
  planCode?: string | null;
  price?: Num | null;
  currencyCode?: string | null;
  endsAt?: string | null;
  periodStatus?: string | null;
}

function ProfilePage() {
  const { t, money, date } = useI18n();
  const profileQ = useTQuery<CafeProfile>(["owner", "cafe-profile"], tget("/cafe-profile"));
  const subQ = useTQuery<SubscriptionOverview | null>(
    ["owner", "subscription"],
    tgetOrNull("/subscription"),
  );
  const [c, setC] = useState<CafeProfile | null>(null);
  const [err, setErr] = useState<Record<string, string>>({});
  useEffect(() => {
    if (profileQ.data) setC(profileQ.data);
  }, [profileQ.data]);
  const set = (patch: Partial<CafeProfile>) => setC((x) => (x ? { ...x, ...patch } : x));
  const save = useTMutation(
    () =>
      tput<CafeProfile>("/cafe-profile", {
        cafeName: c!.cafeName.trim(),
        logoMediaReference: c!.logoMediaReference ?? null,
        primaryColor: c!.primaryColor || null,
        secondaryColor: c!.secondaryColor || null,
        accentColor: c!.accentColor || null,
        contactPhone: c!.contactPhone || null,
        contactEmail: c!.contactEmail || null,
        contactAddress: c!.contactAddress || null,
        timezone: c!.timezone,
        concurrencyToken: c!.concurrencyToken,
      }),
    {
      invalidate: [["owner", "cafe-profile"]],
      success: t("Café profile saved", "تم حفظ ملف المقهى"),
    },
  );
  const uploadLogo = useTMutation(
    (f: File) => {
      const fd = new FormData();
      fd.append("File", f);
      return tapi<CafeProfile>("/cafe-profile/logo", { method: "PUT", body: fd });
    },
    { invalidate: [["owner", "cafe-profile"]], success: t("Logo updated", "تم تحديث الشعار") },
  );
  const onSave = () => {
    if (!c) return;
    const e: Record<string, string> = {};
    if (!c.cafeName.trim()) e.name = t("Café name is required.", "اسم المقهى مطلوب.");
    if (c.contactEmail && !/^\S+@\S+\.\S+$/.test(c.contactEmail))
      e.email = t("Enter a valid email.", "أدخل بريدًا صحيحًا.");
    setErr(e);
    if (Object.keys(e).length) return;
    save.mutate(undefined);
  };
  const sub = subQ.data;
  return (
    <>
      <PageHeader
        title={t("Café profile", "ملف المقهى")}
        description={t(
          "Shown to guests on the menu and receipts.",
          "يظهر للضيوف في القائمة والإيصالات.",
        )}
        actions={
          <Button disabled={!c || save.isPending} onClick={onSave}>
            {t("Save changes", "حفظ التغييرات")}
          </Button>
        }
      />
      <div className="grid gap-6 xl:grid-cols-3">
        <Section className="xl:col-span-2" title={t("Brand & contact", "الهوية والتواصل")}>
          <QueryState
            isLoading={profileQ.isLoading}
            error={profileQ.error}
            refetch={() => void profileQ.refetch()}
            rows={2}
          >
            {c && (
              <>
                <div className="mb-5 flex flex-wrap items-center gap-4">
                  <span className="grid size-20 place-items-center rounded-2xl border bg-muted text-muted-foreground">
                    <ImagePlus className="size-7" />
                  </span>
                  <div>
                    <label className="cursor-pointer text-sm font-semibold text-secondary hover:underline">
                      {t("Upload logo", "رفع الشعار")}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="sr-only"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          if (f.size > 5 * 1024 * 1024) {
                            toast.error(
                              t("Logo must be under 5 MB.", "الشعار يجب أن يكون أقل من 5 ميجا."),
                            );
                            return;
                          }
                          uploadLogo.mutate(f);
                        }}
                      />
                    </label>
                    <p className="mt-1 text-xs text-muted-foreground">
                      JPG / PNG / WebP · {t("up to 5 MB", "حتى 5 ميجا")}
                    </p>
                    {c.logoMediaReference && (
                      <p className="num mt-1 break-all text-[11px] text-muted-foreground" dir="ltr">
                        {c.logoMediaReference}
                      </p>
                    )}
                  </div>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field
                    label={t("Café name", "اسم المقهى")}
                    required
                    error={err.name}
                    className="sm:col-span-2"
                  >
                    <Input value={c.cafeName} onChange={(e) => set({ cafeName: e.target.value })} />
                  </Field>
                  <Field label={t("Phone", "الهاتف")}>
                    <Input
                      dir="ltr"
                      value={c.contactPhone ?? ""}
                      onChange={(e) => set({ contactPhone: e.target.value })}
                    />
                  </Field>
                  <Field label={t("Email", "البريد")} error={err.email}>
                    <Input
                      dir="ltr"
                      type="email"
                      value={c.contactEmail ?? ""}
                      onChange={(e) => set({ contactEmail: e.target.value })}
                    />
                  </Field>
                  <Field label={t("Address", "العنوان")} className="sm:col-span-2">
                    <Input
                      value={c.contactAddress ?? ""}
                      onChange={(e) => set({ contactAddress: e.target.value })}
                    />
                  </Field>
                  <Field label={t("Time zone", "المنطقة الزمنية")}>
                    <Input
                      dir="ltr"
                      value={c.timezone}
                      onChange={(e) => set({ timezone: e.target.value })}
                      placeholder="Africa/Cairo"
                    />
                  </Field>
                  <Field label={t("Currency", "العملة")}>
                    <Input dir="ltr" value={c.currency} disabled />
                  </Field>
                </div>
                <div className="mt-5">
                  <p className="mb-2 text-sm font-semibold">
                    {t("Guest menu colors", "ألوان قائمة الضيف")}
                  </p>
                  <div className="grid gap-4 sm:grid-cols-3">
                    {(
                      [
                        ["primaryColor", t("Primary", "الأساسي")],
                        ["secondaryColor", t("Secondary", "الثانوي")],
                        ["accentColor", t("Accent", "المميز")],
                      ] as const
                    ).map(([key, label]) => (
                      <Field key={key} label={label}>
                        <span className="flex items-center gap-2">
                          <input
                            type="color"
                            aria-label={label}
                            className="h-10 w-12 cursor-pointer rounded-lg border bg-card p-1"
                            value={/^#[0-9a-fA-F]{6}$/.test(c[key] ?? "") ? c[key]! : "#2a1308"}
                            onChange={(e) => set({ [key]: e.target.value })}
                          />
                          <Input
                            dir="ltr"
                            value={c[key] ?? ""}
                            onChange={(e) => set({ [key]: e.target.value })}
                            placeholder="#2A1308"
                          />
                        </span>
                      </Field>
                    ))}
                  </div>
                </div>
              </>
            )}
          </QueryState>
        </Section>
        <Section title={t("Subscription", "الاشتراك")}>
          <QueryState isLoading={subQ.isLoading} error={subQ.error} rows={1}>
            {sub ? (
              <div className="space-y-3 text-sm">
                <div className="rounded-xl bg-espresso-gradient p-4 text-on-dark">
                  <p className="text-xs opacity-70">{t("Current plan", "الخطة الحالية")}</p>
                  <p className="text-xl font-bold">{sub.planName ?? sub.planCode ?? "—"}</p>
                  {sub.price != null && (
                    <p className="num text-xs opacity-80">
                      {money(n(sub.price))} {sub.currencyCode ?? ""}
                    </p>
                  )}
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{t("Status", "الحالة")}</span>
                  <StatusBadge status={statusKey(sub.status)} label={statusLabel(sub.status, t)} />
                </div>
                {sub.endsAt && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">{t("Renews", "التجديد")}</span>
                    <span>{date(sub.endsAt)}</span>
                  </div>
                )}
                <Button asChild variant="outline" className="w-full">
                  <Link to="/owner/subscription">{t("Manage subscription", "إدارة الاشتراك")}</Link>
                </Button>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">—</p>
            )}
          </QueryState>
        </Section>
      </div>
    </>
  );
}
