import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Check, CreditCard, Loader2, Lock, XCircle } from "lucide-react";
import { toast } from "sonner";
import { AuthLayout, Stepper } from "@/components/onboarding/AuthLayout";
import { Field } from "@/components/app/Field";
import { DemoTag } from "@/components/brand/DemoTag";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useI18n } from "@/lib/i18n";
import { api } from "@/lib/api/client";
import {
  PAYMENT_METHODS, PUBLIC_PLANS, YEARLY_DISCOUNT, isEgyptMobile, isUuid, planPrice,
} from "@/components/onboarding/shared";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/get-started")({
  ssr: false,
  validateSearch: (s: Record<string, unknown>): { plan?: string; billing?: "monthly" | "yearly" } => ({
    plan: typeof s.plan === "string" ? s.plan : undefined,
    billing: s.billing === "yearly" ? "yearly" : s.billing === "monthly" ? "monthly" : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Get started — Register your café | EspressoOS" },
      { name: "description", content: "Register your café, choose a plan and complete the subscription payment to request your EspressoOS workspace." },
      { property: "og:title", content: "Register your café on EspressoOS" },
      { property: "og:description", content: "Owner registration, plan selection and subscription checkout." },
    ],
  }),
  component: GetStarted,
});

const CITIES = [["Cairo", "القاهرة"], ["Giza", "الجيزة"], ["Alexandria", "الإسكندرية"], ["Mansoura", "المنصورة"], ["Tanta", "طنطا"], ["Hurghada", "الغردقة"], ["Port Said", "بورسعيد"], ["Assiut", "أسيوط"]] as const;

interface RegistrationResponse { requestId: string; planVersionId: string; state: string; isDuplicate: boolean }
interface PaymentOutcome { requestId: string; state: string; paymentStatus: string }

function GetStarted() {
  const { t, L, money } = useI18n();
  const search = Route.useSearch();
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [f, setF] = useState({
    ownerName: "", email: "", phone: "", password: "",
    cafeName: "", slug: "", city: "Cairo", address: "", businessType: "independent" as "independent" | "chain" | "kiosk", expectedBranches: 1, expectedTables: 10,
    planId: search.plan && PUBLIC_PLANS.some((p) => p.id === search.plan) ? search.plan : "plan_growth", billing: (search.billing ?? "monthly") as "monthly" | "yearly",
    planVersionId: "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [requestId, setRequestId] = useState<string | null>(null);
  const [createdPlanId, setCreatedPlanId] = useState<string | null>(null);
  const [method, setMethod] = useState<string>("card");
  const [reference, setReference] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [paying, setPaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => { setF((x) => ({ ...x, [k]: v })); setErrors((e) => ({ ...e, [k]: "" })); };

  const steps = [t("Account", "الحساب"), t("Business", "النشاط"), t("Plan", "الباقة"), t("Payment", "الدفع")];
  const plan = PUBLIC_PLANS.find((p) => p.id === f.planId) ?? PUBLIC_PLANS[1]!;
  const price = planPrice(f.planId, f.billing);
  // No public plans endpoint yet: use the configured planVersionId, else ask
  // for the one the EspressoOS team provided (manual entry, like payment).
  const effectivePlanVersionId = plan.planVersionId || f.planVersionId.trim();

  const validate = (s: number) => {
    const e: Record<string, string> = {};
    if (s === 0) {
      if (f.ownerName.trim().length < 3) e.ownerName = t("Enter your full name.", "أدخل اسمك بالكامل.");
      if (!/^\S+@\S+\.\S+$/.test(f.email)) e.email = t("Enter a valid email address.", "أدخل بريدًا إلكترونيًا صحيحًا.");
      if (!isEgyptMobile(f.phone)) e.phone = t("Enter an Egyptian mobile number, e.g. 010 1234 5678.", "أدخل رقم موبايل مصري، مثل 010 1234 5678.");
      if (f.password.length < 8) e.password = t("Use at least 8 characters.", "استخدم 8 أحرف على الأقل.");
    }
    if (s === 1) {
      if (f.cafeName.trim().length < 2) e.cafeName = t("Enter your café name.", "أدخل اسم المقهى.");
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(f.slug.trim())) e.slug = t("Use lowercase letters, numbers and hyphens only, e.g. bean-house.", "استخدم حروفًا إنجليزية صغيرة وأرقامًا وشرطات فقط، مثل bean-house.");
      if (f.address.trim().length < 4) e.address = t("Enter the main branch address.", "أدخل عنوان الفرع الرئيسي.");
      if (f.expectedBranches < 1) e.expectedBranches = t("At least 1 branch.", "فرع واحد على الأقل.");
      if (f.expectedTables < 1) e.expectedTables = t("At least 1 table.", "طاولة واحدة على الأقل.");
    }
    if (s === 2 && !isUuid(effectivePlanVersionId)) {
      e.planVersionId = t("Enter the plan version ID provided by the EspressoOS team.", "أدخل معرّف نسخة الباقة الذي أعطاك إياه فريق EspressoOS.");
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const next = async () => {
    if (!validate(step)) return;
    if (step === 2) {
      if (requestId) {
        // Registration already submitted; the backend has no endpoint to
        // change its plan, so don't silently pretend the change applied.
        if (createdPlanId !== f.planId) {
          toast.error(t("Your registration was already submitted with another plan. Contact EspressoOS support to change it, or continue with the submitted plan.", "تم إرسال تسجيلك بباقة أخرى بالفعل. تواصل مع دعم EspressoOS لتغييرها، أو تابع بالباقة المرسلة."));
          return;
        }
        setStep(3);
        return;
      }
      setSubmitting(true);
      try {
        // RegisterOwnerCommand: city/address/business type/branch & table
        // counts and billing period have no backend fields yet — they stay
        // in the form for review context but are not sent (gap Q-P3).
        const r = await api<RegistrationResponse>("/api/v1/onboarding/requests", {
          method: "POST",
          auth: false,
          body: {
            ownerEmail: f.email.trim(),
            ownerFullName: f.ownerName.trim(),
            ownerPhone: f.phone.trim(),
            cafeName: f.cafeName.trim(),
            password: f.password,
            slug: f.slug.trim(),
            planVersionId: effectivePlanVersionId,
          },
        });
        if (r.isDuplicate) {
          toast.info(t("You already have an active registration — showing its status.", "لديك تسجيل قائم بالفعل — نعرض حالته."));
          navigate({ to: "/onboarding/$requestId", params: { requestId: r.requestId } });
          return;
        }
        setRequestId(r.requestId);
        setCreatedPlanId(f.planId);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : t("Registration failed. Please try again.", "فشل التسجيل. حاول مجددًا."));
        return;
      } finally {
        setSubmitting(false);
      }
    }
    setStep((s) => s + 1);
  };

  const pay = async () => {
    if (!requestId) return;
    if (!reference.trim()) {
      setErrors((e) => ({ ...e, reference: t("Enter the payment reference from your transfer/receipt.", "أدخل مرجع الدفع من التحويل/الإيصال.") }));
      return;
    }
    setPaying(true);
    setFailed(false);
    try {
      // Manual payment entry (no provider yet). The endpoint currently
      // accepts no body — method/reference typed here cannot be sent until
      // the backend accepts them (gap Q-P4); the call records the payment
      // attempt for the amount of the registered plan version.
      const r = await api<PaymentOutcome>(`/api/v1/onboarding/requests/${encodeURIComponent(requestId)}/payments`, {
        method: "POST",
        auth: false,
        headers: { "Idempotency-Key": crypto.randomUUID() },
      });
      const outcome = `${r.state} ${r.paymentStatus}`.toLowerCase();
      if (outcome.includes("fail") || outcome.includes("declin")) {
        setFailed(true);
      } else {
        toast.success(t("Payment recorded", "تم تسجيل الدفع"));
        navigate({ to: "/onboarding/$requestId", params: { requestId } });
      }
    } catch (err) {
      setFailed(true);
      toast.error(err instanceof Error ? err.message : t("Payment could not be recorded.", "تعذر تسجيل الدفع."));
    } finally {
      setPaying(false);
    }
  };

  return (
    <AuthLayout>
      <p className="text-sm font-semibold text-secondary">{t("Join as a café owner", "انضم كصاحب مقهى")}</p>
      <h1 className="mt-1 text-3xl font-bold text-ink">{t("Register your café", "سجّل مقهاك")}</h1>
      <p className="mb-8 mt-2 text-sm text-muted-foreground">{t("Takes about 3 minutes. Your workspace is created after our team approves your registration.", "يستغرق 3 دقائق تقريبًا. تُنشأ مساحة العمل بعد اعتماد فريقنا لتسجيلك.")}</p>
      <Stepper steps={steps} current={step} />

      <form onSubmit={(e) => { e.preventDefault(); if (step < 3) void next(); else void pay(); }} noValidate className="page-enter space-y-5" key={step}>
        {step === 0 && (
          <>
            <Field label={t("Full name", "الاسم بالكامل")} htmlFor="ownerName" error={errors.ownerName} required>
              <Input id="ownerName" value={f.ownerName} onChange={(e) => set("ownerName", e.target.value)} autoComplete="name" aria-invalid={!!errors.ownerName} />
            </Field>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label={t("Email", "البريد الإلكتروني")} htmlFor="email" error={errors.email} required>
                <Input id="email" type="email" dir="ltr" value={f.email} onChange={(e) => set("email", e.target.value)} autoComplete="email" aria-invalid={!!errors.email} />
              </Field>
              <Field label={t("Mobile", "الموبايل")} htmlFor="phone" error={errors.phone} required>
                <Input id="phone" type="tel" dir="ltr" placeholder="010 1234 5678" value={f.phone} onChange={(e) => set("phone", e.target.value)} autoComplete="tel" aria-invalid={!!errors.phone} />
              </Field>
            </div>
            <Field label={t("Password", "كلمة المرور")} htmlFor="password" error={errors.password} hint={t("At least 8 characters.", "8 أحرف على الأقل.")} required>
              <Input id="password" type="password" value={f.password} onChange={(e) => set("password", e.target.value)} autoComplete="new-password" aria-invalid={!!errors.password} />
            </Field>
          </>
        )}
        {step === 1 && (
          <>
            <Field label={t("Café name", "اسم المقهى")} htmlFor="cafeName" error={errors.cafeName} required>
              <Input id="cafeName" value={f.cafeName} onChange={(e) => set("cafeName", e.target.value)} aria-invalid={!!errors.cafeName} />
            </Field>
            <Field label={t("Café slug (sign-in ID)", "معرّف المقهى (لتسجيل الدخول)")} htmlFor="slug" error={errors.slug} hint={t("You'll type this with your email and password when signing in, e.g. bean-house.", "ستكتبه مع بريدك وكلمة المرور عند تسجيل الدخول، مثل bean-house.")} required>
              <Input id="slug" dir="ltr" placeholder="bean-house" value={f.slug} onChange={(e) => set("slug", e.target.value.toLowerCase())} aria-invalid={!!errors.slug} />
            </Field>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label={t("City", "المدينة")} required>
                <Select value={f.city} onValueChange={(v) => set("city", v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{CITIES.map(([en, ar]) => <SelectItem key={en} value={en}>{t(en, ar)}</SelectItem>)}</SelectContent>
                </Select>
              </Field>
              <Field label={t("Business type", "نوع النشاط")} required>
                <Select value={f.businessType} onValueChange={(v) => set("businessType", v as typeof f.businessType)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="independent">{t("Independent café", "مقهى مستقل")}</SelectItem>
                    <SelectItem value="chain">{t("Café chain", "سلسلة مقاهي")}</SelectItem>
                    <SelectItem value="kiosk">{t("Kiosk / coffee bar", "كشك / كوفي بار")}</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            </div>
            <Field label={t("Main branch address", "عنوان الفرع الرئيسي")} htmlFor="address" error={errors.address} required>
              <Input id="address" value={f.address} onChange={(e) => set("address", e.target.value)} aria-invalid={!!errors.address} />
            </Field>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label={t("Expected branches", "عدد الفروع المتوقع")} htmlFor="eb" error={errors.expectedBranches}>
                <Input id="eb" type="number" min={1} value={f.expectedBranches} onChange={(e) => set("expectedBranches", Number(e.target.value))} />
              </Field>
              <Field label={t("Tables per branch (approx.)", "عدد الطاولات بالفرع (تقريبًا)")} htmlFor="et" error={errors.expectedTables}>
                <Input id="et" type="number" min={1} value={f.expectedTables} onChange={(e) => set("expectedTables", Number(e.target.value))} />
              </Field>
            </div>
          </>
        )}
        {step === 2 && (
          <>
            <div className="flex items-center justify-between gap-3">
              <div className="inline-flex rounded-xl border border-border bg-card p-1">
                {(["monthly", "yearly"] as const).map((b) => (
                  <button type="button" key={b} onClick={() => set("billing", b)} className={cn("press rounded-lg px-4 py-1.5 text-sm font-semibold", f.billing === b ? "bg-primary text-primary-foreground" : "text-ink hover:bg-accent")}>
                    {b === "monthly" ? t("Monthly", "شهري") : t(`Yearly −${YEARLY_DISCOUNT * 100}%`, `سنوي −${YEARLY_DISCOUNT * 100}%`)}
                  </button>
                ))}
              </div>
              <DemoTag label={t("Indicative plans", "باقات استرشادية")} />
            </div>
            <RadioGroup value={f.planId} onValueChange={(v) => set("planId", v)} className="gap-3">
              {PUBLIC_PLANS.map((p) => (
                <label key={p.id} className={cn("press flex cursor-pointer items-start gap-4 rounded-2xl border p-4 transition-colors", f.planId === p.id ? "border-secondary bg-chip/60 shadow-card" : "border-border bg-card hover:bg-muted")}>
                  <RadioGroupItem value={p.id} className="mt-1" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold">{L(p.name)}</span>
                      {p.popular && <span className="rounded-md bg-secondary px-1.5 py-0.5 text-[10px] font-bold uppercase text-secondary-foreground">{t("Popular", "الأكثر طلبًا")}</span>}
                    </div>
                    <p className="text-xs text-muted-foreground">{L(p.tagline)}</p>
                    <p className="mt-2 text-xs text-muted-foreground">{p.entitlements.slice(0, 3).map((e) => L(e)).join(" · ")}</p>
                  </div>
                  <div className="text-end">
                    <p className="num font-bold">{money(planPrice(p.id, f.billing))}</p>
                    <p className="text-[11px] text-muted-foreground">/{f.billing === "yearly" ? t("year", "سنة") : t("month", "شهر")}</p>
                  </div>
                </label>
              ))}
            </RadioGroup>
            {!plan.planVersionId && (
              <Field label={t("Plan version ID", "معرّف نسخة الباقة")} htmlFor="planVersionId" error={errors.planVersionId} hint={t("Provided by the EspressoOS team for the plan you chose.", "يعطيه لك فريق EspressoOS للباقة التي اخترتها.")} required>
                <Input id="planVersionId" dir="ltr" value={f.planVersionId} onChange={(e) => set("planVersionId", e.target.value)} aria-invalid={!!errors.planVersionId} />
              </Field>
            )}
          </>
        )}
        {step === 3 && (
          <>
            <div className="surface-card divide-y">
              <div className="flex items-center justify-between p-4"><span className="text-sm text-muted-foreground">{t("Café", "المقهى")}</span><span className="font-semibold">{f.cafeName}</span></div>
              <div className="flex items-center justify-between p-4"><span className="text-sm text-muted-foreground">{t("Plan", "الباقة")}</span><span className="font-semibold">{L(plan.name)} · {f.billing === "yearly" ? t("Yearly", "سنوي") : t("Monthly", "شهري")}</span></div>
              <div className="flex items-center justify-between p-4"><span className="font-semibold">{t("Due today", "المستحق اليوم")}</span><span className="num text-xl font-bold">{money(price)}</span></div>
            </div>
            <Field label={t("Payment method", "طريقة الدفع")}>
              <div className="grid gap-2 sm:grid-cols-3">
                {PAYMENT_METHODS.map((m) => (
                  <button type="button" key={m.id} onClick={() => setMethod(m.id)} className={cn("press flex h-12 items-center justify-center gap-2 rounded-xl border text-sm font-semibold", method === m.id ? "border-secondary bg-chip" : "border-border bg-card hover:bg-muted")}>
                    <CreditCard className="size-4" />{L(m.label)}
                  </button>
                ))}
              </div>
            </Field>
            <Field label={t("Payment reference", "مرجع الدفع")} htmlFor="reference" error={errors.reference} hint={t("Manual payment: pay by your chosen method, then enter the transfer/receipt reference here.", "دفع يدوي: ادفع بالطريقة التي اخترتها، ثم أدخل مرجع التحويل/الإيصال هنا.")} required>
              <Input id="reference" dir="ltr" value={reference} onChange={(e) => { setReference(e.target.value); setErrors((x) => ({ ...x, reference: "" })); }} aria-invalid={!!errors.reference} />
            </Field>
            {failed && (
              <div className="row-in flex gap-3 rounded-2xl border border-destructive/30 bg-danger-soft p-4" role="alert">
                <XCircle className="size-5 shrink-0 text-destructive" />
                <div>
                  <p className="text-sm font-bold text-destructive">{t("Payment not recorded", "لم يتم تسجيل الدفع")}</p>
                  <p className="text-xs text-muted-foreground">{t("Your registration is saved but not submitted for review until payment is recorded. Check the reference and try again, or contact EspressoOS support.", "تم حفظ تسجيلك لكنه لن يُرسل للمراجعة حتى يتم تسجيل الدفع. تحقق من المرجع وحاول مجددًا، أو تواصل مع دعم EspressoOS.")}</p>
                </div>
              </div>
            )}
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><Lock className="size-3.5" />{t("Your café is only created after EspressoOS approves your registration.", "يُنشأ مقهاك فقط بعد اعتماد EspressoOS لتسجيلك.")}</p>
          </>
        )}

        <div className="flex items-center justify-between gap-3 pt-2">
          {step > 0 ? (
            <Button type="button" variant="ghost" onClick={() => setStep((s) => s - 1)} disabled={paying || submitting}><ArrowLeft className="flip-rtl" />{t("Back", "رجوع")}</Button>
          ) : (
            <Link to="/" className="text-sm font-semibold text-muted-foreground hover:text-ink">{t("Back to home", "العودة للرئيسية")}</Link>
          )}
          <Button type="submit" variant="hero" size="lg" disabled={paying || submitting} className="min-w-40">
            {paying || submitting ? <><Loader2 className="animate-spin" />{t("Processing…", "جارٍ المعالجة…")}</> : step < 3 ? <>{t("Continue", "متابعة")}<ArrowRight className="flip-rtl" /></> : <><Check />{failed ? t("Try again", "حاول مجددًا") : t(`Pay ${money(price)}`, `ادفع ${money(price)}`)}</>}
          </Button>
        </div>
      </form>
    </AuthLayout>
  );
}
