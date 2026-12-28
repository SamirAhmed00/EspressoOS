import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Bell, Globe2, KeyRound, Printer, Settings2 } from "lucide-react";
import { PageHeader, Section } from "@/components/app/PageHeader";
import { Field } from "@/components/app/Field";
import { QueryState } from "@/components/owner/QueryState";
import { PaymentSettingsSection } from "@/components/owner/PaymentSettingsSection";
import { useOwnerScope } from "@/components/owner/scope";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useI18n } from "@/lib/i18n";
import { tapi } from "@/lib/api/client";
import {
  statusKey,
  statusLabel,
  tget,
  tpost,
  tput,
  useTMutation,
  useTQuery,
  type CafeProfile,
} from "@/components/owner/api";
import { StatusBadge } from "@/components/app/StatusBadge";

export const Route = createFileRoute("/owner/settings")({
  head: () => ({
    meta: [
      { title: "Café settings | EspressoOS" },
      {
        name: "description",
        content: "Receipt printing, guest menu language and owner notification settings.",
      },
      { property: "og:title", content: "Café settings | EspressoOS" },
      {
        property: "og:description",
        content: "Receipt printing, guest menu language and owner notification settings.",
      },
    ],
  }),
  component: OwnerSettings,
});

// No general café-settings endpoint exists yet. This page wires what the backend
// does expose (payment settings, attendance mode, printers, password) and says
// plainly what is still missing instead of saving demo toggles.
function OwnerSettings() {
  const { t } = useI18n();
  const { branches, scopeBranchIds, profile } = useOwnerScope();
  const hardwareQ = useTQuery<Record<string, { name: string; status: string }[]>>(
    ["owner", "print-hardware-names", scopeBranchIds.join(",")],
    async () =>
      Object.fromEntries(
        await Promise.all(
          scopeBranchIds.map(
            async (id) =>
              [
                id,
                await tapi<{ name: string; status: string }[]>(`/branches/${id}/printers`).catch(
                  () => [],
                ),
              ] as const,
          ),
        ),
      ),
    { enabled: scopeBranchIds.length > 0 },
  );
  return (
    <>
      <PageHeader
        title={t("Café settings", "إعدادات المقهى")}
        description={t(
          "How your café runs day to day. Branding and contact details live in Café profile.",
          "طريقة تشغيل مقهاك يوميًا. الهوية وبيانات التواصل في ملف المقهى.",
        )}
        actions={
          <Button asChild variant="outline">
            <Link to="/owner/profile">{t("Café profile", "ملف المقهى")}</Link>
          </Button>
        }
      />
      <div className="grid gap-6 xl:grid-cols-2">
        <Section
          icon={Printer}
          title={t("Receipts & printing", "الإيصالات والطباعة")}
          description={t(
            "Digital receipts are always issued once a bill is fully paid. Paper printing follows your print routes.",
            "الإيصال الرقمي يصدر دائمًا عند سداد الفاتورة بالكامل. الطباعة الورقية تتبع مسارات الطباعة.",
          )}
        >
          <div className="space-y-2">
            <p className="text-xs font-semibold text-muted-foreground">
              {t("Branch printers", "طابعات الفروع")}
            </p>
            {branches.map((b) => (
              <div key={b.id} className="rounded-xl border border-border p-3 text-sm">
                <span className="font-medium">{b.name}</span>
                {(hardwareQ.data?.[b.id] ?? []).map((p) => (
                  <p
                    key={p.name}
                    className="mt-1 flex items-center justify-between gap-2 text-muted-foreground"
                  >
                    <span>{p.name}</span>
                    <StatusBadge status={statusKey(p.status)} label={statusLabel(p.status, t)} />
                  </p>
                ))}
                {hardwareQ.data && (hardwareQ.data[b.id]?.length ?? 0) === 0 && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {t("No printers registered.", "لا طابعات مسجلة.")}
                  </p>
                )}
              </div>
            ))}
          </div>
          <Button asChild variant="outline" size="sm" className="mt-4">
            <Link to="/owner/printing">
              {t("Manage printing & stations", "إدارة الطباعة والمحطات")}
            </Link>
          </Button>
        </Section>

        <PaymentSettingsSection />

        <Section
          icon={Globe2}
          title={t("Guest menu", "قائمة الضيوف")}
          description={t(
            "Guests can always switch language on their phone.",
            "يمكن للضيف دائمًا تغيير اللغة من هاتفه.",
          )}
        >
          <div className="grid gap-2 text-sm sm:grid-cols-2">
            <ReadOnly label={t("Currency", "العملة")} value={profile?.currency ?? "—"} />
            <ReadOnly label={t("Time zone", "المنطقة الزمنية")} value={profile?.timezone ?? "—"} />
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            {t(
              "Default guest language and other café preferences don't have a backend endpoint yet.",
              "لغة الضيف الافتراضية وباقي تفضيلات المقهى ليس لها endpoint في الباك إند بعد.",
            )}
          </p>
          <Button asChild variant="outline" size="sm" className="mt-3">
            <Link to="/owner/profile">{t("Edit in Café profile", "التعديل من ملف المقهى")}</Link>
          </Button>
        </Section>

        <AttendanceSettings />

        <Section
          icon={Bell}
          title={t("Owner notifications", "إشعارات المالك")}
          description={t(
            "Choose what reaches your notification bell.",
            "اختر ما يصل إلى جرس الإشعارات.",
          )}
        >
          <p className="text-sm text-muted-foreground">
            {t(
              "Tenant notifications and notification preferences aren't available in the backend yet. Pending orders and stock alerts appear as sidebar badges.",
              "إشعارات المقهى وتفضيلاتها غير متاحة في الباك إند بعد. الطلبات المعلقة وتنبيهات المخزون تظهر كشارات في القائمة الجانبية.",
            )}
          </p>
          <Button asChild variant="outline" size="sm" className="mt-3">
            <Link to="/owner/notifications">{t("Open notifications", "فتح الإشعارات")}</Link>
          </Button>
        </Section>

        <ChangePassword />
      </div>
    </>
  );
}

function AttendanceSettings() {
  const { t } = useI18n();
  const q = useTQuery<{ mode: string; concurrencyToken: string }>(
    ["owner", "attendance-settings"],
    tget("/attendance/settings"),
  );
  const [mode, setMode] = useState("");
  useEffect(() => {
    if (q.data) setMode(q.data.mode);
  }, [q.data]);
  const save = useTMutation(
    () => tput("/attendance/settings", { mode, concurrencyToken: q.data!.concurrencyToken }),
    {
      invalidate: [["owner", "attendance-settings"]],
      success: t("Attendance settings saved", "تم حفظ إعدادات الحضور"),
    },
  );
  return (
    <Section
      icon={Settings2}
      title={t("Attendance", "الحضور")}
      description={t("How staff check in and out.", "طريقة تسجيل حضور وانصراف الموظفين.")}
    >
      <QueryState isLoading={q.isLoading} error={q.error} refetch={() => void q.refetch()} rows={1}>
        <div className="flex flex-wrap items-end gap-3">
          <Field label={t("Attendance mode", "وضع الحضور")} className="min-w-52 flex-1">
            <Input dir="ltr" value={mode} onChange={(e) => setMode(e.target.value)} />
          </Field>
          <Button disabled={!mode.trim() || save.isPending} onClick={() => save.mutate(undefined)}>
            {t("Save", "حفظ")}
          </Button>
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          {t(
            "The backend stores the mode as a free-form value; use the exact value your attendance devices expect.",
            "يحفظ الباك إند الوضع كقيمة حرة؛ استخدم القيمة الدقيقة التي تتوقعها أجهزة الحضور.",
          )}
        </p>
      </QueryState>
    </Section>
  );
}

function ChangePassword() {
  const { t } = useI18n();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [err, setErr] = useState("");
  const change = useTMutation(
    () => tpost("/me/password", { currentPassword: current, newPassword: next }),
    { success: t("Password changed", "تم تغيير كلمة المرور") },
  );
  return (
    <Section
      icon={KeyRound}
      title={t("Your password", "كلمة مرورك")}
      description={t("Change the password you sign in with.", "غيّر كلمة المرور التي تدخل بها.")}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("Current password", "كلمة المرور الحالية")}>
          <Input
            dir="ltr"
            type="password"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
            autoComplete="current-password"
          />
        </Field>
        <Field label={t("New password", "كلمة المرور الجديدة")} error={err}>
          <Input
            dir="ltr"
            type="password"
            value={next}
            onChange={(e) => setNext(e.target.value)}
            autoComplete="new-password"
          />
        </Field>
      </div>
      <div className="mt-4 flex justify-end">
        <Button
          disabled={!current || change.isPending}
          onClick={() => {
            if (next.length < 6) {
              setErr(t("At least 6 characters.", "6 أحرف على الأقل."));
              return;
            }
            setErr("");
            change.mutate(undefined, {
              onSuccess: () => {
                setCurrent("");
                setNext("");
              },
            });
          }}
        >
          {t("Change password", "تغيير كلمة المرور")}
        </Button>
      </div>
    </Section>
  );
}

function ReadOnly({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-muted/70 p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="font-semibold">{value}</p>
    </div>
  );
}
