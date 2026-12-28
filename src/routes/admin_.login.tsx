import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Loader2, LogIn, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { AuthLayout } from "@/components/onboarding/AuthLayout";
import { Field } from "@/components/app/Field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/lib/i18n";
import { loginAdmin, ApiError } from "@/lib/api/client";

export const Route = createFileRoute("/admin_/login")({
  ssr: false,
  validateSearch: (s: Record<string, unknown>): { email?: string } => ({
    email: typeof s.email === "string" ? s.email : undefined,
  }),
  head: () => ({ meta: [{ title: "Platform admin sign in | EspressoOS" }, { name: "description", content: "Sign in to the EspressoOS platform console." }] }),
  component: AdminLogin,
});

/** Platform-admin sign-in only. Café owners and staff use /login. */
function AdminLogin() {
  const { t } = useI18n();
  const search = Route.useSearch();
  const navigate = useNavigate();
  const [email, setEmail] = useState(search.email ?? "");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState<{ email?: string; password?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const n: typeof err = {};
    if (!/^\S+@\S+\.\S+$/.test(email)) n.email = t("Enter a valid email address.", "أدخل بريدًا إلكترونيًا صحيحًا.");
    if (!password) n.password = t("Enter your password.", "أدخل كلمة المرور.");
    setErr(n);
    if (Object.keys(n).length) return;
    setBusy(true);
    try {
      await loginAdmin(email.trim(), password);
      toast.success(t("Signed in", "تم تسجيل الدخول"));
      navigate({ to: "/admin" });
    } catch (ex) {
      setErr({ form: ex instanceof ApiError ? ex.message : t("Sign-in failed. Check your details and try again.", "فشل تسجيل الدخول. تحقق من بياناتك وحاول مرة أخرى.") });
    } finally { setBusy(false); }
  };

  return (
    <AuthLayout>
      <span className="inline-flex items-center gap-2 rounded-full bg-chip px-3 py-1.5 text-xs font-bold text-primary">
        <ShieldCheck className="size-4" />
        {t("Platform admin", "إدارة المنصة")}
      </span>
      <h1 className="mt-4 text-3xl font-bold text-ink">{t("Admin sign in", "دخول إدارة المنصة")}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{t("For the EspressoOS platform team only.", "لفريق منصة EspressoOS فقط.")}</p>
      <form onSubmit={submit} noValidate className="mt-8 space-y-5">
        {err.form && <p className="row-in rounded-xl bg-danger-soft p-3 text-sm font-medium text-destructive" role="alert">{err.form}</p>}
        <Field label={t("Email", "البريد الإلكتروني")} htmlFor="admin-email" error={err.email} required>
          <Input id="admin-email" type="email" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" aria-invalid={!!err.email} />
        </Field>
        <Field label={t("Password", "كلمة المرور")} htmlFor="admin-pw" error={err.password} required>
          <Input id="admin-pw" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" aria-invalid={!!err.password} />
        </Field>
        <div className="flex justify-end">
          <Button type="submit" variant="hero" size="lg" disabled={busy} className="min-w-32">{busy ? <Loader2 className="animate-spin" /> : <LogIn className="flip-rtl" />}{t("Sign in", "دخول")}</Button>
        </div>
      </form>
    </AuthLayout>
  );
}
