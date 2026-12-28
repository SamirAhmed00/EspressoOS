import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Circle, Clock, CreditCard, Loader2, PartyPopper, Rocket, XCircle } from "lucide-react";
import { toast } from "sonner";
import { AuthLayout } from "@/components/onboarding/AuthLayout";
import { StatusBadge } from "@/components/app/StatusBadge";
import { Field } from "@/components/app/Field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/lib/i18n";
import { api, ApiError } from "@/lib/api/client";
import { PAYMENT_METHODS, shortId, type PublicOnboardingStatus } from "@/components/onboarding/shared";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/onboarding/$requestId")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Registration status | EspressoOS" },
      { name: "description", content: "Track your EspressoOS subscription payment, admin review and workspace provisioning." },
      { property: "og:title", content: "Your EspressoOS registration status" },
      { property: "og:description", content: "Payment, review and provisioning — each tracked separately." },
    ],
  }),
  component: OnboardingStatus,
});

/**
 * GET /api/v1/onboarding/requests/{id}/status returns only { status } in the
 * public vocabulary: registered | awaiting_review | approved | provisioning
 * | ready | rejected | failed. Café/plan/date/reason details are not exposed
 * to the applicant yet (gap Q-P6), so this page shows status + reference only.
 * Polls while non-terminal (realtime is still being built in the backend).
 */
function OnboardingStatus() {
  const { requestId } = Route.useParams();
  const { t, L } = useI18n();
  const queryClient = useQueryClient();
  const [method, setMethod] = useState<string>("card");
  const [reference, setReference] = useState("");
  const [refErr, setRefErr] = useState("");

  const query = useQuery({
    queryKey: ["onboarding-status", requestId],
    queryFn: () => api<{ status: PublicOnboardingStatus }>(
      `/api/v1/onboarding/requests/${encodeURIComponent(requestId)}/status`, { auth: false },
    ),
    refetchInterval: (q) => {
      const s = q.state.data?.status;
      return s === "ready" || s === "rejected" || s === "failed" ? false : 15000;
    },
    retry: false,
  });

  const pay = useMutation({
    mutationFn: () => api<{ requestId: string; state: string; paymentStatus: string }>(
      `/api/v1/onboarding/requests/${encodeURIComponent(requestId)}/payments`,
      { method: "POST", auth: false, headers: { "Idempotency-Key": crypto.randomUUID() } },
    ),
    onSuccess: (r) => {
      const outcome = `${r.state} ${r.paymentStatus}`.toLowerCase();
      if (outcome.includes("fail") || outcome.includes("declin")) {
        toast.error(t("Payment not recorded — check the reference and try again.", "لم يتم تسجيل الدفع — تحقق من المرجع وحاول مجددًا."));
      } else {
        toast.success(t("Payment recorded", "تم تسجيل الدفع"));
      }
      void queryClient.invalidateQueries({ queryKey: ["onboarding-status", requestId] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : t("Payment could not be recorded.", "تعذر تسجيل الدفع.")),
  });

  if (query.isPending) {
    return (
      <AuthLayout>
        <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />{t("Loading your registration status…", "جارٍ تحميل حالة تسجيلك…")}</p>
      </AuthLayout>
    );
  }

  if (query.isError || !query.data) {
    const notFound = query.error instanceof ApiError && query.error.status === 404;
    return (
      <AuthLayout>
        <h1 className="text-2xl font-bold">{notFound ? t("Registration not found", "التسجيل غير موجود") : t("Couldn't load your status", "تعذر تحميل حالتك")}</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {notFound
            ? t("This link may be incorrect or the registration no longer exists.", "ربما الرابط غير صحيح أو التسجيل لم يعد موجودًا.")
            : t("Something went wrong while checking your registration. Please try again.", "حدث خطأ أثناء التحقق من تسجيلك. حاول مجددًا.")}
        </p>
        <div className="mt-6 flex flex-wrap gap-2">
          {!notFound && <Button variant="hero" onClick={() => void query.refetch()}>{t("Try again", "حاول مجددًا")}</Button>}
          <Button asChild variant={notFound ? "hero" : "ghost"}><Link to="/get-started">{t("Start a new registration", "ابدأ تسجيلًا جديدًا")}</Link></Button>
        </div>
      </AuthLayout>
    );
  }

  const status = query.data.status;
  const awaitingPayment = status === "registered";
  const awaitingReview = status === "awaiting_review";
  const provisioning = status === "approved" || status === "provisioning";
  const ready = status === "ready";
  const rejected = status === "rejected";
  const failed = status === "failed";

  const headline = awaitingPayment
    ? { icon: CreditCard, tone: "text-warning", title: t("Payment not completed", "لم يكتمل الدفع"), body: t("Your registration is saved. Complete the subscription payment to send it for review.", "تم حفظ تسجيلك. أكمل دفع الاشتراك لإرساله للمراجعة.") }
    : awaitingReview
      ? { icon: Clock, tone: "text-secondary", title: t("Awaiting EspressoOS review", "بانتظار مراجعة EspressoOS"), body: t("Payment received. Our team is reviewing your café. Your workspace is not created until it's approved.", "تم استلام الدفع. يراجع فريقنا بيانات مقهاك، ولن تُنشأ مساحة العمل قبل الاعتماد.") }
      : rejected
        ? { icon: XCircle, tone: "text-destructive", title: t("Registration not approved", "لم يتم اعتماد التسجيل"), body: t("We couldn't approve this registration. Contact EspressoOS support about the reason and any refund.", "تعذر اعتماد هذا التسجيل. تواصل مع دعم EspressoOS لمعرفة السبب وأي استرداد.") }
        : ready
          ? { icon: PartyPopper, tone: "text-success", title: t("Your café is ready!", "مقهاك جاهز!"), body: t("Your isolated EspressoOS workspace has been provisioned. Sign in to set up your menu and tables.", "تم تجهيز مساحة عمل EspressoOS المستقلة. سجّل الدخول لإعداد القائمة والطاولات.") }
          : failed
            ? { icon: XCircle, tone: "text-destructive", title: t("Something went wrong", "حدث خطأ ما"), body: t("Your payment failed, the request was cancelled, or provisioning hit a problem. Contact EspressoOS support and mention your registration reference.", "فشل الدفع، أو أُلغي الطلب، أو واجه التجهيز مشكلة. تواصل مع دعم EspressoOS واذكر مرجع تسجيلك.") }
            : { icon: Rocket, tone: "text-secondary", title: t("Approved — preparing your workspace", "تم الاعتماد — نجهز مساحة العمل"), body: t("We're creating your café's database and default settings. This page updates automatically.", "ننشئ قاعدة بيانات مقهاك والإعدادات الافتراضية. هذه الصفحة تتحدث تلقائيًا.") };
  const H = headline.icon;

  const paidDone = awaitingReview || provisioning || ready;
  const track = [
    { label: t("Subscription payment", "دفع الاشتراك"), status: paidDone ? "paid" : rejected ? "rejected" : failed ? "failed" : "pay_pending", done: paidDone },
    { label: t("EspressoOS admin review", "مراجعة إدارة EspressoOS"), status: awaitingPayment ? "not_started" : awaitingReview ? "awaiting_review" : rejected ? "rejected" : failed ? "failed" : "approved", done: provisioning || ready },
    { label: t("Workspace provisioning", "تجهيز مساحة العمل"), status: ready ? "succeeded" : provisioning ? "running" : "not_started", done: ready },
  ];

  return (
    <AuthLayout aside={<><p className="text-sm font-semibold">{t("Your registration", "تسجيلك")}</p><p className="mt-1 text-xs text-muted-foreground">{t("Three separate states: payment, approval and provisioning.", "ثلاث حالات منفصلة: الدفع والاعتماد والتجهيز.")}</p></>}>
      <div className="flex items-center gap-2"><span className="text-xs text-muted-foreground">#{shortId(requestId)}</span></div>
      <div className="mt-4 flex items-start gap-4">
        <span className={cn("icon-pop grid size-14 shrink-0 place-items-center rounded-2xl bg-chip", headline.tone)}><H className="size-7" /></span>
        <div>
          <h1 className="text-2xl font-bold text-ink sm:text-3xl">{headline.title}</h1>
          <p className="mt-1.5 text-sm text-muted-foreground">{headline.body}</p>
        </div>
      </div>

      <ol className="mt-8 space-y-3">
        {track.map((s, i) => (
          <li key={s.label} className="surface-card flex items-center gap-4 p-4">
            {s.done ? <CheckCircle2 className="size-6 shrink-0 text-success" /> : <Circle className="size-6 shrink-0 text-border" />}
            <div className="min-w-0 flex-1">
              <p className="text-xs text-muted-foreground">{t(`Step ${i + 1}`, `الخطوة ${i + 1}`)}</p>
              <p className="font-semibold">{s.label}</p>
            </div>
            <StatusBadge status={s.status} />
          </li>
        ))}
      </ol>

      {provisioning && (
        <div className="surface-card mt-4 p-5">
          <p className="flex items-center gap-2 text-sm font-semibold"><Loader2 className="size-4 animate-spin text-secondary" />{t("Provisioning in progress", "التجهيز قيد التنفيذ")}</p>
          <p className="mt-2 text-xs text-muted-foreground">{t("Step-by-step progress isn't available yet — this page refreshes automatically and will show when your café is ready.", "تقدم الخطوات غير متاح بعد — هذه الصفحة تتحدث تلقائيًا وستعرض عندما يجهز مقهاك.")}</p>
        </div>
      )}

      <div className="surface-card mt-4 grid gap-3 p-5 text-sm sm:grid-cols-2">
        <div><p className="text-xs text-muted-foreground">{t("Registration reference", "مرجع التسجيل")}</p><p className="font-mono text-xs font-semibold" dir="ltr">{requestId}</p></div>
        <div><p className="text-xs text-muted-foreground">{t("Status", "الحالة")}</p><p className="font-semibold">{status}</p></div>
      </div>

      {awaitingPayment && (
        <div className="surface-card mt-4 space-y-4 p-5">
          <Field label={t("Payment method", "طريقة الدفع")}>
            <div className="grid gap-2 sm:grid-cols-3">
              {PAYMENT_METHODS.map((m) => (
                <button type="button" key={m.id} onClick={() => setMethod(m.id)} className={cn("press flex h-12 items-center justify-center gap-2 rounded-xl border text-sm font-semibold", method === m.id ? "border-secondary bg-chip" : "border-border bg-card hover:bg-muted")}>
                  <CreditCard className="size-4" />{L(m.label)}
                </button>
              ))}
            </div>
          </Field>
          <Field label={t("Payment reference", "مرجع الدفع")} htmlFor="reference" error={refErr} hint={t("Manual payment: pay by your chosen method, then enter the transfer/receipt reference here.", "دفع يدوي: ادفع بالطريقة التي اخترتها، ثم أدخل مرجع التحويل/الإيصال هنا.")} required>
            <Input id="reference" dir="ltr" value={reference} onChange={(e) => { setReference(e.target.value); setRefErr(""); }} aria-invalid={!!refErr} />
          </Field>
          <Button variant="hero" disabled={pay.isPending} onClick={() => {
            if (!reference.trim()) { setRefErr(t("Enter the payment reference from your transfer/receipt.", "أدخل مرجع الدفع من التحويل/الإيصال.")); return; }
            pay.mutate();
          }}>
            {pay.isPending ? <><Loader2 className="animate-spin" />{t("Processing…", "جارٍ المعالجة…")}</> : t("Record payment", "تسجيل الدفع")}
          </Button>
        </div>
      )}

      <div className="mt-6 flex flex-wrap gap-2">
        {ready && (
          <Button asChild variant="hero" size="lg"><Link to="/login">{t("Sign in to your café", "سجّل الدخول لمقهاك")}</Link></Button>
        )}
        <Button asChild variant="ghost"><Link to="/">{t("Back to home", "العودة للرئيسية")}</Link></Button>
      </div>
    </AuthLayout>
  );
}
