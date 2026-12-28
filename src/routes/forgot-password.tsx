import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { LifeBuoy } from "lucide-react";
import { AuthLayout } from "@/components/onboarding/AuthLayout";
import { Field } from "@/components/app/Field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/forgot-password")({
  head: () => ({
    meta: [
      { title: "Reset password | EspressoOS" },
      { name: "description", content: "Request a EspressoOS password reset link." },
      { property: "og:title", content: "Reset your EspressoOS password" },
      { property: "og:description", content: "Password recovery for owners and staff." },
    ],
  }),
  component: Forgot,
});

/**
 * No forgot/reset-password endpoint exists in the backend yet (only
 * PUT /t/{slug}/api/v1/me/password while signed in, and owner-initiated
 * staff reset). This page must not fake a sent email: submitting explains
 * that reset currently goes through EspressoOS support / the café owner.
 * Open question Q-P5 in cafehub-audit/report-public-admin.md.
 */
function Forgot() {
  const { t } = useI18n();
  const [email, setEmail] = useState("");
  const [err, setErr] = useState("");
  const [submitted, setSubmitted] = useState(false);
  return (
    <AuthLayout>
      {submitted ? (
        <div className="page-enter">
          <span className="icon-pop grid size-14 place-items-center rounded-2xl bg-chip text-secondary"><LifeBuoy className="size-7" /></span>
          <h1 className="mt-5 text-2xl font-bold">{t("Password reset isn't available online yet", "إعادة تعيين كلمة المرور غير متاحة أونلاين بعد")}</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {t(
              `We can't email a reset link yet, so no message was sent to ${email}. To reset your password, contact EspressoOS support — or, if you're a staff member, ask your café owner to reset it for you.`,
              `لا يمكننا إرسال رابط إعادة تعيين بالبريد بعد، فلم تُرسل أي رسالة إلى ${email}. لإعادة تعيين كلمة المرور تواصل مع دعم EspressoOS — أو إذا كنت من فريق العمل، اطلب من صاحب المقهى إعادة تعيينها لك.`,
            )}
          </p>
          <Button asChild className="mt-6"><Link to="/login">{t("Back to sign in", "العودة لتسجيل الدخول")}</Link></Button>
        </div>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); if (!/^\S+@\S+\.\S+$/.test(email)) { setErr(t("Enter a valid email address.", "أدخل بريدًا إلكترونيًا صحيحًا.")); return; } setSubmitted(true); }} noValidate className="space-y-5">
          <h1 className="text-3xl font-bold">{t("Reset your password", "إعادة تعيين كلمة المرور")}</h1>
          <p className="text-sm text-muted-foreground">{t("Enter the email you registered with.", "أدخل البريد الذي سجلت به.")}</p>
          <Field label={t("Email", "البريد الإلكتروني")} htmlFor="email" error={err} required>
            <Input id="email" type="email" dir="ltr" value={email} onChange={(e) => { setEmail(e.target.value); setErr(""); }} aria-invalid={!!err} />
          </Field>
          <div className="flex items-center justify-between">
            <Link to="/login" className="text-sm font-semibold text-muted-foreground hover:text-ink">{t("Back", "رجوع")}</Link>
            <Button type="submit" variant="hero" size="lg">{t("Continue", "متابعة")}</Button>
          </div>
        </form>
      )}
    </AuthLayout>
  );
}
