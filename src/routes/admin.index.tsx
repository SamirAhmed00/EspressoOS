import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, ArrowRight, CheckCircle2, CreditCard, History, Inbox, Layers, Loader2, Rocket } from "lucide-react";
import { PageHeader, Section } from "@/components/app/PageHeader";
import { StatCard } from "@/components/app/StatCard";
import { StatusBadge } from "@/components/app/StatusBadge";
import { BarsChart, DonutChart, SplitBar } from "@/components/app/Charts";
import { EmptyState } from "@/components/app/EmptyState";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { api } from "@/lib/api/client";
import type { AdminNotification, OffsetPage, OnboardingRequestListItem } from "@/components/onboarding/shared";

export const Route = createFileRoute("/admin/")({ component: AdminOverview });

const DAY = 86_400_000;

/**
 * Platform overview from real endpoints: onboarding requests
 * (GET /api/v1/admin/onboarding-requests) + notification attempts
 * (GET /api/v1/admin/notifications). There is no platform dashboard /
 * tenants / MRR endpoint yet, so tenant & subscription-health widgets show
 * an honest unavailable state (backend-plan items Q-A1/Q-A2).
 */
function AdminOverview() {
  const { t, num, relative, dayMonth } = useI18n();
  const requestsQ = useQuery({
    queryKey: ["admin-onboarding-requests", "overview"],
    queryFn: () => api<OffsetPage<OnboardingRequestListItem>>(
      "/api/v1/admin/onboarding-requests?Page=1&PageSize=100&IncludeTotalCount=true",
    ),
    retry: false,
  });
  const notificationsQ = useQuery({
    queryKey: ["admin-notifications", "overview"],
    queryFn: () => api<OffsetPage<AdminNotification>>(
      "/api/v1/admin/notifications?Page=1&PageSize=6&IncludeTotalCount=true",
    ),
    retry: false,
  });

  if (requestsQ.isPending) {
    return <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />{t("Loading platform data…", "جارٍ تحميل بيانات المنصة…")}</p>;
  }
  if (requestsQ.isError) {
    return (
      <EmptyState icon={AlertTriangle} title={t("Couldn't load platform data", "تعذر تحميل بيانات المنصة")}
        description={requestsQ.error instanceof Error ? requestsQ.error.message : t("Please try again.", "حاول مجددًا.")}
        action={<Button onClick={() => void requestsQ.refetch()}>{t("Try again", "حاول مجددًا")}</Button>} />
    );
  }

  const requests = requestsQ.data.items;
  const total = requestsQ.data.totalCount ?? requests.length;
  const byState = (s: string) => requests.filter((r) => r.state === s);
  const pending = byState("PaidAwaitingReview");
  const approved = byState("Approved");
  const awaitingPayment = [...byState("AwaitingPayment"), ...byState("PaymentFailed")];
  const notifications = notificationsQ.data?.items ?? [];

  // Onboarding pipeline: payment, review and provisioning are separate states.
  const stages = [
    { key: "awaiting_payment", label: t("Awaiting payment", "بانتظار الدفع"), count: byState("AwaitingPayment").length, color: "var(--chart-4)" },
    { key: "awaiting_review", label: t("Paid · awaiting review", "مدفوع · بانتظار المراجعة"), count: pending.length, color: "var(--chart-2)" },
    { key: "provisioning", label: t("Approved · provisioning", "معتمد · قيد التجهيز"), count: approved.length, color: "var(--chart-3)" },
    { key: "rejected", label: t("Rejected", "مرفوض"), count: byState("Rejected").length, color: "var(--chart-5)" },
    { key: "failed", label: t("Payment failed / cancelled", "فشل الدفع / ملغي"), count: byState("PaymentFailed").length + byState("Cancelled").length, color: "var(--chart-1)" },
  ];

  // Registrations per week from real request records (last 8 weeks).
  const now = new Date(); now.setHours(0, 0, 0, 0);
  const weekStart = now.getTime() - 6 * DAY;
  const weeks = Array.from({ length: 8 }, (_, i) => {
    const from = weekStart - (7 - i) * 7 * DAY;
    const to = from + 7 * DAY;
    return { week: from, regs: requests.filter((r) => { const tt = new Date(r.createdAt).getTime(); return tt >= from && tt < to; }).length };
  });
  const totalRegs = weeks.reduce((s, w) => s + w.regs, 0);
  const byStatus = stages.filter((s) => s.count > 0).map((s) => ({ name: s.label, value: s.count }));

  return (
    <>
      <PageHeader title={t("Platform overview", "نظرة عامة على المنصة")} description={t("Tenants, onboarding, subscriptions and provisioning across EspressoOS. Café sales are never shown here.", "المستأجرون والانضمام والاشتراكات والتجهيز عبر EspressoOS. لا تُعرض مبيعات المقاهي هنا.")}
        actions={<Button asChild><Link to="/admin/requests"><Inbox />{t("Review queue", "قائمة المراجعة")}{pending.length > 0 && <span className="num rounded-full bg-sand px-1.5 text-[11px] font-bold text-primary">{pending.length}</span>}</Link></Button>} />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard icon={Inbox} tone="dark" label={t("Registration requests", "طلبات التسجيل")} value={total} format={(n) => num(n)} sub={t("All time", "الإجمالي")} />
        <StatCard icon={Inbox} label={t("Awaiting review", "بانتظار المراجعة")} value={pending.length} format={(n) => num(n)} sub={t("Paid, not yet approved", "مدفوع ولم يُعتمد بعد")} delay={60} />
        <StatCard icon={CheckCircle2} label={t("Approved", "معتمد")} value={approved.length} format={(n) => num(n)} sub={t("Provisioning or live", "قيد التجهيز أو فعّال")} delay={120} />
        <StatCard icon={AlertTriangle} label={t("Awaiting payment", "بانتظار الدفع")} value={awaitingPayment.length} format={(n) => num(n)} sub={t("Unpaid or payment failed", "غير مدفوع أو فشل الدفع")} delay={180} />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-12">
        <Section className="xl:col-span-8" icon={Layers} title={t("Onboarding pipeline", "مسار الانضمام")} description={t("Payment, approval and provisioning are independent steps. Provisioning starts only after approval.", "الدفع والاعتماد والتجهيز خطوات مستقلة. لا يبدأ التجهيز إلا بعد الاعتماد.")}>
          <SplitBar parts={stages.map((s) => ({ label: s.label, value: s.count, color: s.color }))} />
          <ul className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
            {stages.map((s) => (
              <li key={s.key} className="rounded-xl border border-border p-3">
                <span className="flex min-h-8 items-start gap-1.5 text-[11px] leading-tight text-muted-foreground"><span className="mt-1 size-2 shrink-0 rounded-full" style={{ background: s.color }} /><span className="line-clamp-2">{s.label}</span></span>
                <p className="num mt-1 text-xl font-bold">{num(s.count)}</p>
              </li>
            ))}
          </ul>
          <p className="mb-2 mt-6 text-xs font-semibold text-ink">{t("Waiting for your review", "بانتظار مراجعتك")}</p>
          {pending.length === 0 ? <EmptyState icon={Inbox} title={t("No requests waiting", "لا توجد طلبات منتظرة")} description={t("New paid registrations appear here for review.", "التسجيلات المدفوعة الجديدة تظهر هنا للمراجعة.")} /> : (
            <ul className="divide-y divide-border">
              {pending.map((r) => (
                <li key={r.requestId} className="row-in flex flex-wrap items-center gap-3 py-3">
                  <span className="grid size-10 place-items-center rounded-xl bg-chip font-bold text-primary">{r.cafeName.charAt(0)}</span>
                  <div className="min-w-0 flex-1"><p className="font-semibold">{r.cafeName}</p><p className="text-xs text-muted-foreground">{r.ownerFullName} · {r.tenantSlug} · {relative(r.createdAt)}</p></div>
                  <StatusBadge status="paid" />
                  <Button asChild size="sm"><Link to="/admin/requests/$id" params={{ id: r.requestId }}>{t("Review", "مراجعة")}</Link></Button>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section className="xl:col-span-4" icon={Rocket} title={t("Provisioning status", "حالة التجهيز")} actions={<Button asChild variant="ghost" size="sm"><Link to="/admin/provisioning">{t("Open", "فتح")}</Link></Button>}>
          {approved.length === 0 ? <EmptyState icon={CheckCircle2} title={t("Nothing in progress", "لا شيء قيد التنفيذ")} description={t("Approved cafés appear here while their workspace is set up.", "تظهر المقاهي المعتمدة هنا أثناء تجهيز مساحتها.")} /> : (
            <>
              <ul className="space-y-3">
                {approved.map((r) => (
                  <li key={r.requestId} className="rounded-xl border border-border p-3">
                    <div className="flex items-center justify-between gap-2"><p className="truncate font-semibold">{r.cafeName}</p><StatusBadge status="approved" /></div>
                    <p className="mt-1 text-xs text-muted-foreground">{r.tenantSlug} · {relative(r.createdAt)}</p>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-muted-foreground">{t("Step-by-step provisioning progress isn't exposed by the backend yet.", "تقدم خطوات التجهيز غير متاح من الباك إند بعد.")}</p>
            </>
          )}
        </Section>

        <Section className="xl:col-span-4" icon={Layers} title={t("Requests by status", "الطلبات حسب الحالة")}>
          {byStatus.length === 0
            ? <EmptyState icon={Inbox} title={t("No requests yet", "لا توجد طلبات بعد")} />
            : <DonutChart data={byStatus} fmt={(n) => num(n)} height={140} center={{ label: t("Total", "الإجمالي"), value: num(requests.length) }} />}
        </Section>
        <Section className="xl:col-span-4" icon={CreditCard} title={t("Subscription health", "صحة الاشتراكات")} actions={<Button asChild variant="ghost" size="sm"><Link to="/admin/subscriptions">{t("Subscriptions", "الاشتراكات")}</Link></Button>}>
          <EmptyState icon={CreditCard} title={t("Not available yet", "غير متاح بعد")}
            description={t("The backend only exposes subscription data per tenant — there's no platform-wide list or revenue endpoint yet.", "الباك إند يعرض بيانات الاشتراك لكل مستأجر فقط — لا توجد قائمة شاملة أو إيرادات للمنصة بعد.")} />
        </Section>
        <Section className="xl:col-span-4" icon={Inbox} title={t("Registrations per week", "التسجيلات أسبوعيًا")} description={t(`${totalRegs} registration request(s) in the last 8 weeks`, `${totalRegs} طلب تسجيل في آخر 8 أسابيع`)}>
          <BarsChart data={weeks as never} dataKey="regs" xKey="week" fmt={(n) => num(n)} xFmt={(v) => dayMonth(Number(v))} height={200} names={{ regs: t("Registrations", "التسجيلات") }} />
        </Section>

        <Section className="xl:col-span-12" icon={History} title={t("Platform notifications", "إشعارات المنصة")} description={t("Notification delivery attempts recorded by the backend.", "محاولات إرسال الإشعارات المسجلة في الباك إند.")} actions={<Button asChild variant="ghost" size="sm"><Link to="/admin/audit">{t("Audit log", "سجل التدقيق")}<ArrowRight className="flip-rtl" /></Link></Button>}>
          {notificationsQ.isPending ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />{t("Loading…", "جارٍ التحميل…")}</p>
          ) : notificationsQ.isError ? (
            <p className="text-sm text-muted-foreground">{t("Couldn't load notifications.", "تعذر تحميل الإشعارات.")}</p>
          ) : notifications.length === 0 ? (
            <EmptyState icon={History} title={t("No notifications yet", "لا توجد إشعارات بعد")} />
          ) : (
            <ul className="grid gap-x-8 gap-y-3 md:grid-cols-2">
              {notifications.map((n) => (
                <li key={n.id} className="flex gap-3 text-sm">
                  <span className="mt-1.5 size-2 shrink-0 rounded-full bg-secondary" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate"><span className="font-semibold">{n.kind}</span>{n.lastErrorCode ? ` · ${n.lastErrorCode}` : ""}</p>
                    <p className="text-xs text-muted-foreground">{relative(n.createdAt)} · {t(`${n.attempts} attempt(s)`, `${n.attempts} محاولة`)}</p>
                  </div>
                  <StatusBadge status={n.state.toLowerCase()} label={n.state} />
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </>
  );
}
