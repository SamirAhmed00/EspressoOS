import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Loader2, LogIn } from "lucide-react";
import { toast } from "sonner";
import { AuthLayout } from "@/components/onboarding/AuthLayout";
import { Field } from "@/components/app/Field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/lib/i18n";
import { loginTenant, sessionHome, ApiError } from "@/lib/api/client";

export const Route = createFileRoute("/login")({
  ssr: false,
  validateSearch: (s: Record<string, unknown>): { email?: string; slug?: string } => ({
    email: typeof s.email === "string" ? s.email : undefined,
    slug: typeof s.slug === "string" ? s.slug : undefined,
  }),
  head: () => ({ meta: [{ title: "Sign in | EspressoOS" }, { name: "description", content: "Sign in to your EspressoOS owner or staff workspace." }] }),
  component: Login,
});

function Login() {
  const { t } = useI18n();
  const search = Route.useSearch();
  const navigate = useNavigate();
  const [email, setEmail] = useState(search.email ?? "");
  const [password, setPassword] = useState("");
  const [slug, setSlug] = useState(search.slug ?? "");
  const [err, setErr] = useState<{ email?: string; password?: string; slug?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const n: typeof err = {};
    if (!/^\S+@\S+\.\S+$/.test(email)) n.email = t("Enter a valid email address.", "أدخل بريدًا إلكترونيًا صحيحًا.");
    if (!password) n.password = t("Enter your password.", "أدخل كلمة المرور.");
    if (!slug.trim()) n.slug = t("Enter your café slug.", "أدخل معرّف المقهى (Slug).");
    setErr(n);
    if (Object.keys(n).length) return;
    setBusy(true);
    try {
      const s = await loginTenant(slug.trim().toLowerCase(), email.trim(), password);
      toast.success(t("Signed in", "تم تسجيل الدخول"));
      navigate({ to: sessionHome(s) as never });
    } catch (ex) {
      setErr({ form: ex instanceof ApiError ? ex.message : t("Sign-in failed. Check your details and try again.", "فشل تسجيل الدخول. تحقق من بياناتك وحاول مرة أخرى.") });
    } finally { setBusy(false); }
  };

  return (
    <AuthLayout>
      <h1 className="text-3xl font-bold text-ink">{t("Sign in", "تسجيل الدخول")}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{t("For café owners and staff of provisioned cafés.", "لأصحاب وموظفي المقاهي المفعّلة.")}</p>
      <form onSubmit={submit} noValidate className="mt-8 space-y-5">
        {err.form && <p className="row-in rounded-xl bg-danger-soft p-3 text-sm font-medium text-destructive" role="alert">{err.form}</p>}
        <Field label={t("Café slug", "معرّف المقهى (Slug)")} htmlFor="slug" error={err.slug} required>
          <Input id="slug" dir="ltr" value={slug} onChange={(e) => setSlug(e.target.value)} autoComplete="organization" placeholder="my-cafe" aria-invalid={!!err.slug} />
        </Field>
        <Field label={t("Email", "البريد الإلكتروني")} htmlFor="email" error={err.email} required>
          <Input id="email" type="email" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" aria-invalid={!!err.email} />
        </Field>
        <Field label={t("Password", "كلمة المرور")} htmlFor="pw" error={err.password} required>
          <Input id="pw" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" aria-invalid={!!err.password} />
        </Field>
        <div className="flex items-center justify-between">
          <Link to="/forgot-password" className="text-sm font-semibold text-secondary hover:underline">{t("Forgot password?", "نسيت كلمة المرور؟")}</Link>
          <Button type="submit" variant="hero" size="lg" disabled={busy} className="min-w-32">{busy ? <Loader2 className="animate-spin" /> : <LogIn className="flip-rtl" />}{t("Sign in", "دخول")}</Button>
        </div>
      </form>
    </AuthLayout>
  );
}
