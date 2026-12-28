import { useEffect, useState } from "react";
import { CreditCard } from "lucide-react";
import { Section } from "@/components/app/PageHeader";
import { Field } from "@/components/app/Field";
import { QueryState } from "./QueryState";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useI18n } from "@/lib/i18n";
import { tget, tput, useTMutation, useTQuery } from "./api";

interface PaymentSettings {
  onlineEnabled: boolean;
  methodLabel: string;
  paymentLink?: string | null;
  paymentAddress?: string | null;
  displayName?: string | null;
  concurrencyToken: string;
}

/** GET/PUT /payment-settings — manual online-payment instructions shown to guests (no provider yet). */
export function PaymentSettingsSection() {
  const { t } = useI18n();
  const q = useTQuery<PaymentSettings>(["owner", "payment-settings"], tget("/payment-settings"));
  const [form, setForm] = useState<PaymentSettings | null>(null);
  useEffect(() => {
    if (q.data) setForm(q.data);
  }, [q.data]);
  const save = useTMutation(
    () =>
      tput("/payment-settings", {
        onlineEnabled: form!.onlineEnabled,
        methodLabel: form!.methodLabel || null,
        paymentLink: form!.paymentLink || null,
        paymentAddress: form!.paymentAddress || null,
        displayName: form!.displayName || null,
        concurrencyToken: form!.concurrencyToken,
      }),
    {
      invalidate: [["owner", "payment-settings"]],
      success: t("Payment settings saved", "تم حفظ إعدادات الدفع"),
    },
  );
  return (
    <Section
      icon={CreditCard}
      title={t("Online payment settings", "إعدادات الدفع الأونلاين")}
      description={t(
        "Manual entry for now: guests see these instructions and upload a payment proof for you to confirm. No payment provider is connected yet.",
        "إدخال يدوي حاليًا: يرى الضيوف هذه التعليمات ويرفعون إثبات دفع لتأكيده. لا يوجد مزود دفع متصل بعد.",
      )}
    >
      <QueryState isLoading={q.isLoading} error={q.error} refetch={() => void q.refetch()} rows={1}>
        {form && (
          <div className="space-y-4">
            <label className="flex items-center justify-between rounded-xl border p-3">
              <span className="text-sm font-semibold">
                {t("Accept online payments", "قبول الدفع الأونلاين")}
              </span>
              <Switch
                checked={form.onlineEnabled}
                onCheckedChange={(v) => setForm({ ...form, onlineEnabled: v })}
              />
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label={t("Method label", "اسم طريقة الدفع")}
                hint={t("e.g. InstaPay, Vodafone Cash", "مثال: InstaPay، فودافون كاش")}
              >
                <Input
                  value={form.methodLabel ?? ""}
                  onChange={(e) => setForm({ ...form, methodLabel: e.target.value })}
                />
              </Field>
              <Field label={t("Display name", "الاسم المعروض")}>
                <Input
                  value={form.displayName ?? ""}
                  onChange={(e) => setForm({ ...form, displayName: e.target.value })}
                />
              </Field>
              <Field label={t("Payment link", "رابط الدفع")}>
                <Input
                  dir="ltr"
                  value={form.paymentLink ?? ""}
                  onChange={(e) => setForm({ ...form, paymentLink: e.target.value })}
                  placeholder="https://…"
                />
              </Field>
              <Field label={t("Payment address / number", "عنوان/رقم الدفع")}>
                <Input
                  dir="ltr"
                  value={form.paymentAddress ?? ""}
                  onChange={(e) => setForm({ ...form, paymentAddress: e.target.value })}
                  placeholder="01x xxxx xxxx"
                />
              </Field>
            </div>
            <div className="flex justify-end">
              <Button disabled={save.isPending} onClick={() => save.mutate(undefined)}>
                {t("Save payment settings", "حفظ إعدادات الدفع")}
              </Button>
            </div>
          </div>
        )}
      </QueryState>
    </Section>
  );
}
