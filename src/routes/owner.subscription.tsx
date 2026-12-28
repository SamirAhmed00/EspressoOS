import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { BadgeCheck, CalendarClock, CreditCard, Receipt } from "lucide-react";
import { PageHeader, Section } from "@/components/app/PageHeader";
import { StatusBadge } from "@/components/app/StatusBadge";
import { EmptyState } from "@/components/app/EmptyState";
import { Field } from "@/components/app/Field";
import { QueryState } from "@/components/owner/QueryState";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/lib/i18n";
import { ApiError } from "@/lib/api/client";
import { DAY } from "@/components/owner/scope";
import {
  listAll,
  n,
  statusKey,
  statusLabel,
  tgetOrNull,
  tpost,
  tput,
  useTMutation,
  useTQuery,
  type Num,
} from "@/components/owner/api";

export const Route = createFileRoute("/owner/subscription")({
  head: () => ({
    meta: [
      { title: "Subscription | EspressoOS" },
      {
        name: "description",
        content: "Your EspressoOS plan, renewal date and subscription payments.",
      },
      { property: "og:title", content: "Subscription | EspressoOS" },
      {
        property: "og:description",
        content: "Your EspressoOS plan, renewal date and subscription payments.",
      },
    ],
  }),
  component: OwnerSubscription,
});

interface Overview {
  subscriptionId: string;
  tenantStatus: string;
  status: string;
  planVersionId?: string | null;
  planCode?: string | null;
  planName?: string | null;
  planVersionNumber?: Num | null;
  price?: Num | null;
  currencyCode?: string | null;
  periodNumber?: Num | null;
  periodStatus?: string | null;
  startsAt?: string | null;
  endsAt?: string | null;
}
interface HistoryItem {
  id: string;
  fromStatus?: string | null;
  toStatus: string;
  periodNumber?: Num | null;
  actorReference?: string | null;
  reason?: string | null;
  occurredAt: string;
}
interface Renewal {
  id: string;
  status: string;
  planVersionId: string;
  proposedPrice: Num;
  proposedCurrencyCode: string;
  requestedAt: string;
  expiresAt: string;
}

function OwnerSubscription() {
  const { t, money, date, dateTime } = useI18n();
  const subQ = useTQuery<Overview | null>(["owner", "subscription"], tgetOrNull("/subscription"));
  const historyQ = useTQuery<HistoryItem[]>(["owner", "subscription-history"], () =>
    listAll<HistoryItem>("/subscription/history").catch((e: unknown) => {
      // No subscription provisioned yet -> backend 404s history too.
      if (e instanceof ApiError && e.status === 404) return [];
      throw e;
    }),
  );
  const [planVersionId, setPlanVersionId] = useState("");
  const [renewalId, setRenewalId] = useState("");
  const [lastRenewal, setLastRenewal] = useState<Renewal | null>(null);
  const invalidate = [
    ["owner", "subscription"],
    ["owner", "subscription-history"],
  ];
  const nextPlan = useTMutation(
    () => tput<Renewal>("/subscription/next-plan", { planVersionId: planVersionId.trim() }),
    { invalidate, success: t("Next plan requested", "تم طلب الخطة التالية") },
  );
  const decide = useTMutation(
    (action: "approve" | "decline") =>
      tpost<Renewal>(`/subscription/renewal/${renewalId.trim()}/${action}`),
    { invalidate },
  );
  const sub = subQ.data;
  const daysLeft = sub?.endsAt
    ? Math.ceil((new Date(sub.endsAt).getTime() - Date.now()) / DAY)
    : null;
  const history = (historyQ.data ?? [])
    .slice()
    .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));
  return (
    <>
      <PageHeader
        title={t("Subscription", "الاشتراك")}
        description={t(
          "Your EspressoOS plan, renewal and subscription history. Payment is manual for now — no provider is connected yet.",
          "خطة EspressoOS والتجديد وسجل الاشتراك. الدفع يدوي حاليًا — لا يوجد مزود دفع متصل بعد.",
        )}
      />
      <QueryState
        isLoading={subQ.isLoading}
        error={subQ.error}
        refetch={() => void subQ.refetch()}
        rows={2}
      >
        {!sub ? (
          <EmptyState icon={CreditCard} title={t("No subscription found", "لا يوجد اشتراك")} />
        ) : (
          <div className="grid gap-6 xl:grid-cols-3">
            <Section
              className="xl:col-span-2"
              icon={BadgeCheck}
              title={t("Current plan", "الخطة الحالية")}
            >
              <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <p className="text-2xl font-bold text-ink">
                    {sub.planName ?? sub.planCode ?? "—"}
                  </p>
                  {sub.planVersionNumber != null && (
                    <p className="text-sm text-muted-foreground">
                      {t("Plan version", "إصدار الخطة")} {n(sub.planVersionNumber)}
                    </p>
                  )}
                  {sub.price != null && (
                    <p className="num mt-3 text-lg font-bold">
                      {money(n(sub.price))}{" "}
                      <span className="text-sm font-normal text-muted-foreground">
                        {sub.currencyCode ?? ""}
                      </span>
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  <StatusBadge status={statusKey(sub.status)} label={statusLabel(sub.status, t)} />
                  {sub.periodStatus && (
                    <StatusBadge
                      status={statusKey(sub.periodStatus)}
                      label={statusLabel(sub.periodStatus, t)}
                    />
                  )}
                </div>
              </div>
              <dl className="mt-5 grid gap-2 text-sm sm:grid-cols-2">
                {sub.startsAt && (
                  <div className="flex justify-between rounded-xl bg-muted/70 p-3">
                    <dt className="text-muted-foreground">{t("Period started", "بدأت الفترة")}</dt>
                    <dd className="num font-semibold">{date(sub.startsAt)}</dd>
                  </div>
                )}
                {sub.endsAt && (
                  <div className="flex justify-between rounded-xl bg-muted/70 p-3">
                    <dt className="text-muted-foreground">{t("Period ends", "تنتهي الفترة")}</dt>
                    <dd className="num font-semibold">{date(sub.endsAt)}</dd>
                  </div>
                )}
                {sub.periodNumber != null && (
                  <div className="flex justify-between rounded-xl bg-muted/70 p-3">
                    <dt className="text-muted-foreground">{t("Period", "الفترة")}</dt>
                    <dd className="num font-semibold">#{n(sub.periodNumber)}</dd>
                  </div>
                )}
                <div className="flex justify-between rounded-xl bg-muted/70 p-3">
                  <dt className="text-muted-foreground">{t("Café status", "حالة المقهى")}</dt>
                  <dd>
                    <StatusBadge
                      status={statusKey(sub.tenantStatus)}
                      label={statusLabel(sub.tenantStatus, t)}
                    />
                  </dd>
                </div>
              </dl>
            </Section>
            <Section icon={CalendarClock} title={t("Renewal", "التجديد")}>
              {daysLeft !== null ? (
                <>
                  <p className="num text-3xl font-bold text-ink">
                    {Math.max(daysLeft, 0)}
                    <span className="ms-1 text-sm font-normal text-muted-foreground">
                      {t("days left", "يوم متبقٍ")}
                    </span>
                  </p>
                  <p className="num mt-1 text-sm text-muted-foreground">
                    {daysLeft >= 0
                      ? t(
                          `Renews on ${date(sub.endsAt!, "long")}`,
                          `يتجدد في ${date(sub.endsAt!, "long")}`,
                        )
                      : t(
                          `Renewal was due on ${date(sub.endsAt!, "long")}`,
                          `كان التجديد مستحقًا في ${date(sub.endsAt!, "long")}`,
                        )}
                  </p>
                </>
              ) : (
                <p className="text-sm text-muted-foreground">—</p>
              )}
              {statusKey(sub.status) === "past_due" && (
                <p className="mt-3 rounded-xl bg-warning-soft p-3 text-sm text-warning">
                  {t(
                    "Your last renewal payment didn't go through. Contact EspressoOS support to settle it manually.",
                    "لم تكتمل دفعة التجديد الأخيرة. تواصل مع دعم EspressoOS لتسويتها يدويًا.",
                  )}
                </p>
              )}
              <div className="mt-4 space-y-3">
                <Field
                  label={t("Next plan version ID", "معرف إصدار الخطة التالية")}
                  hint={t(
                    "Manual entry — plan catalog isn't exposed to cafés yet. Ask EspressoOS support for the ID.",
                    "إدخال يدوي — كتالوج الخطط غير متاح للمقاهي بعد. اطلب المعرف من دعم EspressoOS.",
                  )}
                >
                  <Input
                    dir="ltr"
                    value={planVersionId}
                    onChange={(e) => setPlanVersionId(e.target.value)}
                    placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                  />
                </Field>
                <Button
                  className="w-full"
                  variant="outline"
                  disabled={!planVersionId.trim() || nextPlan.isPending}
                  onClick={() =>
                    nextPlan.mutate(undefined, {
                      onSuccess: (r) => {
                        setLastRenewal(r);
                        setRenewalId(r.id);
                      },
                    })
                  }
                >
                  <CreditCard />
                  {t("Request next plan", "طلب الخطة التالية")}
                </Button>
                {lastRenewal && (
                  <p className="num rounded-xl bg-tint p-3 text-xs">
                    {t("Renewal", "التجديد")} <span dir="ltr">{lastRenewal.id}</span> ·{" "}
                    {statusLabel(lastRenewal.status, t)} · {money(n(lastRenewal.proposedPrice))}{" "}
                    {lastRenewal.proposedCurrencyCode} · {t("expires", "ينتهي")}{" "}
                    {dateTime(lastRenewal.expiresAt)}
                  </p>
                )}
                <Field
                  label={t("Renewal request ID", "معرف طلب التجديد")}
                  hint={t(
                    "Approve or decline a renewal request by its ID.",
                    "اعتمد أو ارفض طلب تجديد بمعرفه.",
                  )}
                >
                  <Input
                    dir="ltr"
                    value={renewalId}
                    onChange={(e) => setRenewalId(e.target.value)}
                    placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                  />
                </Field>
                <div className="flex gap-2">
                  <Button
                    className="flex-1"
                    disabled={!renewalId.trim() || decide.isPending}
                    onClick={() => decide.mutate("approve", { onSuccess: setLastRenewal })}
                  >
                    {t("Approve renewal", "اعتماد التجديد")}
                  </Button>
                  <Button
                    className="flex-1"
                    variant="outline"
                    disabled={!renewalId.trim() || decide.isPending}
                    onClick={() => decide.mutate("decline", { onSuccess: setLastRenewal })}
                  >
                    {t("Decline", "رفض")}
                  </Button>
                </div>
              </div>
            </Section>
            <Section
              className="xl:col-span-3"
              icon={Receipt}
              title={t("Subscription history", "سجل الاشتراك")}
              description={t(
                "Status changes recorded by the backend.",
                "تغييرات الحالة المسجلة في الباك إند.",
              )}
            >
              <QueryState isLoading={historyQ.isLoading} error={historyQ.error} rows={2}>
                {history.length === 0 ? (
                  <EmptyState icon={Receipt} title={t("No history yet", "لا يوجد سجل بعد")} />
                ) : (
                  <ul className="divide-y divide-border">
                    {history.map((h) => (
                      <li key={h.id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
                        <span className="num flex-1 text-muted-foreground">
                          {dateTime(h.occurredAt)}
                          {h.periodNumber != null && (
                            <>
                              {" "}
                              · {t("Period", "الفترة")} #{n(h.periodNumber)}
                            </>
                          )}
                          {h.reason && <> · {h.reason}</>}
                        </span>
                        {h.fromStatus && (
                          <>
                            <StatusBadge
                              status={statusKey(h.fromStatus)}
                              label={statusLabel(h.fromStatus, t)}
                            />
                            <span aria-hidden>→</span>
                          </>
                        )}
                        <StatusBadge
                          status={statusKey(h.toStatus)}
                          label={statusLabel(h.toStatus, t)}
                        />
                      </li>
                    ))}
                  </ul>
                )}
              </QueryState>
            </Section>
          </div>
        )}
      </QueryState>
    </>
  );
}
