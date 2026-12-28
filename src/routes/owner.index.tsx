import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  BarChart3,
  Boxes,
  ClipboardList,
  Clock,
  Coins,
  CreditCard,
  History,
  PackagePlus,
  QrCode,
  Receipt,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Store,
  Trophy,
  Users,
  Wifi,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeader, Section } from "@/components/app/PageHeader";
import { StatCard } from "@/components/app/StatCard";
import { StatusBadge } from "@/components/app/StatusBadge";
import { EmptyState } from "@/components/app/EmptyState";
import { BarList, BarsChart, DonutChart, TrendChart } from "@/components/app/Charts";
import { QueryState } from "@/components/owner/QueryState";
import { InsightCard } from "@/components/owner/InsightCard";
import { RangeTabs } from "@/components/owner/RangeTabs";
import { useOwnerScope, useRange, ymd, apiEndYmd } from "@/components/owner/scope";
import {
  deltaOf,
  useBranchDashboards,
  useDashboard,
  useDashboardTrend,
  usePreviousDashboard,
} from "@/components/owner/dashboard";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { getSession } from "@/lib/api/client";
import {
  countPendingOrders,
  listAll,
  listRecentOrders,
  n,
  qs,
  statusKey,
  statusLabel,
  tget,
  useTQuery,
  type InsightsResponse,
  type OrderItem,
} from "@/components/owner/api";

export const Route = createFileRoute("/owner/")({ component: OwnerDashboard });

interface LeakageResponse {
  notice: string;
  signals: {
    key: string;
    count: number | string;
    value: number | string;
    hasMoreContributors: boolean;
  }[];
}
interface AlertRow {
  id: string;
  itemName: string;
  kind: string;
  state: string;
  quantity?: number | string | null;
  expiryDate?: string | null;
}

function OwnerDashboard() {
  const { t } = useI18n();
  const { cafeName, branches, branchId, scopeBranchIds } = useOwnerScope();
  const { key, range, custom, setKey, setCustom, refresh } = useRange(
    "7d",
    "owner-dashboard-range",
  );
  const dashQ = useDashboard(range, branchId);
  const prevQ = usePreviousDashboard(range, branchId);
  const trend = useDashboardTrend(range, branchId, !dashQ.isLoading);
  const branchDash = useBranchDashboards(
    range,
    branches.map((b) => b.id),
    !dashQ.isLoading,
  );
  const leakageQ = useTQuery<LeakageResponse>(
    ["owner", "leakage", ymd(range.from), ymd(range.to), branchId ?? "all"],
    tget(`/dashboard/leakage${qs({ from: ymd(range.from), to: apiEndYmd(range), branchId })}`),
  );
  const insightsQ = useTQuery<InsightsResponse>(
    ["owner", "insights", ymd(range.from), ymd(range.to), branchId ?? "all"],
    tget(`/insights${qs({ from: ymd(range.from), to: apiEndYmd(range), branchId })}`),
  );
  const alertsQ = useTQuery<AlertRow[]>(
    ["owner", "inventory-alerts", "open", branchId ?? "all"],
    () =>
      listAll<AlertRow>("/inventory/alerts", {
        ...(branchId ? { BranchId: branchId } : {}),
        State: "Open",
      }),
    { refetchInterval: 60_000 },
  );
  const pendingQ = useTQuery<number>(
    ["owner", "orders-pending-count", branchId ?? "all"],
    () => countPendingOrders(scopeBranchIds),
    { enabled: scopeBranchIds.length > 0, refetchInterval: 30_000 },
  );
  const ordersQ = useTQuery<OrderItem[]>(
    ["owner", "orders-recent", branchId ?? "all"],
    () => listRecentOrders(scopeBranchIds, 20),
    { enabled: scopeBranchIds.length > 0, refetchInterval: 30_000 },
  );
  const { money, num, pct, dayMonth, hourLabel, relative, date } = useI18n();
  const m = dashQ.data?.metrics;
  const prev = prevQ.data?.metrics;
  const rangeLabel =
    key === "today"
      ? t("Today", "اليوم")
      : key === "7d"
        ? t("Last 7 days", "آخر 7 أيام")
        : key === "30d"
          ? t("Last 30 days", "آخر 30 يومًا")
          : `${date(range.from)} – ${date(range.to)}`;
  const branchName = branchId
    ? (branches.find((b) => b.id === branchId)?.name ?? "")
    : t("All branches", "كل الفروع");
  const vsLabel =
    key === "today"
      ? t("vs yesterday, same hours", "مقارنة بأمس، نفس الساعات")
      : t("vs previous period", "مقارنة بالفترة السابقة");
  const hour = new Date().getHours();
  const greeting =
    hour < 12
      ? t("Good morning", "صباح الخير")
      : hour < 18
        ? t("Good afternoon", "نهارك سعيد")
        : t("Good evening", "مساء الخير");
  const firstName = ((getSession()?.me as { fullName?: string } | undefined)?.fullName ?? "").split(
    " ",
  )[0];
  const wifiRate = m?.wifiAttachRate.rate == null ? null : n(m.wifiAttachRate.rate);
  const recentOrders = (ordersQ.data ?? [])
    .slice()
    .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))
    .slice(0, 8);
  const pending = pendingQ.data ?? 0;

  return (
    <>
      <PageHeader
        title={`${greeting}${firstName ? `, ${firstName}` : ""}`}
        description={t(
          "Your business at a glance. Every number below comes from the same orders, bills and payments your team works with.",
          "عملك في لمحة. كل رقم أدناه يأتي من نفس الطلبات والفواتير والمدفوعات التي يعمل بها فريقك.",
        )}
        actions={
          <>
            <RangeTabs value={key} onChange={setKey} custom={custom} onCustom={setCustom} />
            <Button
              variant="outline"
              onClick={() => {
                refresh();
                void dashQ.refetch();
                toast.success(t("Dashboard refreshed", "تم تحديث اللوحة"));
              }}
            >
              <RefreshCw className={dashQ.isFetching ? "animate-spin" : ""} />
              {t("Refresh", "تحديث")}
            </Button>
            <Button asChild>
              <Link to="/owner/orders">
                <ClipboardList />
                {t("Live orders", "الطلبات المباشرة")}
                {pending > 0 && (
                  <span className="num rounded-full bg-sand px-1.5 text-[11px] font-bold text-primary">
                    {pending}
                  </span>
                )}
              </Link>
            </Button>
          </>
        }
      />
      <p className="mb-4 text-sm text-muted-foreground">
        {cafeName} · {rangeLabel} · {branchName}
      </p>

      <QueryState
        isLoading={dashQ.isLoading}
        error={dashQ.error}
        refetch={() => void dashQ.refetch()}
        rows={4}
      >
        {m && (
          <>
            <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
              <StatCard
                icon={Coins}
                tone="dark"
                label={t("Revenue (gross sales)", "الإيراد (إجمالي المبيعات)")}
                value={n(m.sales)}
                format={(x) => money(x)}
                delta={prev ? deltaOf(n(m.sales), n(prev.sales)) : null}
                deltaLabel={vsLabel}
                hint={
                  dashQ.data?.metricDefinitions.find((d) => d.key.toLowerCase().includes("sales"))
                    ?.formula
                }
              />
              <StatCard
                icon={ClipboardList}
                label={t("Orders", "الطلبات")}
                value={n(m.orders)}
                format={(x) => num(x)}
                delta={prev ? deltaOf(n(m.orders), n(prev.orders)) : null}
                deltaLabel={vsLabel}
                delay={60}
              />
              <StatCard
                icon={Receipt}
                label={t("Average order value", "متوسط قيمة الطلب")}
                value={n(m.averageOrderValue)}
                format={(x) => money(x)}
                delta={prev ? deltaOf(n(m.averageOrderValue), n(prev.averageOrderValue)) : null}
                deltaLabel={vsLabel}
                delay={120}
              />
              <StatCard
                icon={Wifi}
                label={t("WiFi attach rate", "نسبة إرفاق الواي فاي")}
                value={wifiRate ?? 0}
                format={(x) =>
                  wifiRate === null ? "—" : pct(Math.round(x * (x <= 1 ? 1000 : 10)) / 10)
                }
                sub={m.wifiAttachRate.reason ?? undefined}
                delay={180}
              />
            </div>

            <div className="mt-6 grid gap-6 xl:grid-cols-12">
              <Section
                className="xl:col-span-8"
                collapseId="owner-revenue"
                icon={BarChart3}
                title={t("Revenue trend", "اتجاه الإيراد")}
                description={`${rangeLabel} · ${branchName}`}
              >
                {trend.points.every((p) => p.sales === 0) ? (
                  <EmptyState
                    icon={BarChart3}
                    title={t("No sales in this period", "لا مبيعات في هذه الفترة")}
                    description={t(
                      "Try a longer date range or another branch.",
                      "جرّب فترة أطول أو فرعًا آخر.",
                    )}
                  />
                ) : (
                  <TrendChart
                    data={trend.points}
                    dataKey="sales"
                    xKey="t"
                    fmt={(x) => money(x)}
                    xFmt={(x) => dayMonth(Number(x))}
                  />
                )}
              </Section>
              <Section
                className="xl:col-span-4"
                collapseId="owner-payments"
                icon={CreditCard}
                title={t("Payment split", "توزيع المدفوعات")}
                description={t("Confirmed payment records", "سجلات الدفع المؤكدة")}
              >
                <DonutChart
                  data={[
                    { name: t("Cash", "نقدي"), value: n(m.paymentSplit.cash) },
                    { name: t("Online", "أونلاين"), value: n(m.paymentSplit.online) },
                  ]}
                  fmt={(x) => money(x)}
                  center={{
                    label: t("Confirmed collected", "المحصّل المؤكد"),
                    value: money(n(m.collected)),
                  }}
                />
                <dl className="mt-4 space-y-1.5 text-sm">
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">
                      {t("Revenue in period", "إيراد الفترة")}
                    </dt>
                    <dd className="num font-semibold">{money(n(m.sales))}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">
                      {t("Confirmed collected", "المحصّل المؤكد")}
                    </dt>
                    <dd className="num font-semibold">{money(n(m.collected))}</dd>
                  </div>
                </dl>
              </Section>

              <Section
                className="xl:col-span-5"
                collapseId="owner-best"
                icon={Trophy}
                title={t("Best sellers", "الأكثر مبيعًا")}
                description={`${rangeLabel} · ${branchName}`}
              >
                {m.bestSellersBySales.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    {t("No sales in this period", "لا مبيعات في هذه الفترة")}
                  </p>
                ) : (
                  <BarList
                    items={m.bestSellersBySales
                      .slice(0, 8)
                      .map((p) => ({ label: p.name, value: n(p.sales), sub: `×${n(p.quantity)}` }))}
                    fmt={(x) => money(x)}
                  />
                )}
              </Section>
              <Section
                className="xl:col-span-7"
                collapseId="owner-peak"
                icon={Clock}
                title={t("Peak hours", "ساعات الذروة")}
                description={`${rangeLabel} · ${branchName}`}
              >
                {m.peakHours.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    {t("No orders in this period.", "لا طلبات في هذه الفترة.")}
                  </p>
                ) : (
                  <BarsChart
                    data={m.peakHours.map((h) => ({ hour: n(h.hour), orders: n(h.orders) }))}
                    dataKey="orders"
                    xKey="hour"
                    fmt={(x) => num(x)}
                    xFmt={(h) => hourLabel(Number(h))}
                    highlight={(row) =>
                      Number(row.orders) === Math.max(...m.peakHours.map((h) => n(h.orders)))
                    }
                  />
                )}
              </Section>

              <Section
                className="xl:col-span-6"
                collapseId="owner-leakage"
                icon={ShieldAlert}
                title={t("Revenue leakage signals", "مؤشرات تسرب الإيراد")}
                description={
                  leakageQ.data?.notice ??
                  t(
                    "Signals to review — not confirmed losses",
                    "مؤشرات للمراجعة — وليست خسائر مؤكدة",
                  )
                }
              >
                <QueryState isLoading={leakageQ.isLoading} error={leakageQ.error} rows={1}>
                  {(leakageQ.data?.signals.length ?? 0) === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      {t("No leakage signals in this period.", "لا مؤشرات تسرب في هذه الفترة.")}
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {leakageQ.data!.signals.map((s) => (
                        <li
                          key={s.key}
                          className="flex items-center justify-between gap-3 rounded-xl bg-warning-soft px-3 py-2 text-sm"
                        >
                          <span className="font-medium">{s.key}</span>
                          <span className="num text-muted-foreground">×{num(n(s.count))}</span>
                          <span className="num font-bold">{money(n(s.value))}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </QueryState>
              </Section>
              <Section
                className="xl:col-span-6"
                collapseId="owner-inventory"
                icon={Boxes}
                title={t("Inventory alerts", "تنبيهات المخزون")}
                description={branchName}
                actions={
                  <Button asChild size="sm" variant="ghost">
                    <Link to="/owner/inventory">
                      {t("Open inventory", "فتح المخزون")}
                      <ArrowRight className="size-3.5 flip-rtl" />
                    </Link>
                  </Button>
                }
              >
                {(alertsQ.data?.length ?? 0) === 0 && m.nearExpiryItems.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    {t("No stock alerts right now.", "لا تنبيهات مخزون حاليًا.")}
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {(alertsQ.data ?? []).slice(0, 6).map((a) => (
                      <li
                        key={a.id}
                        className="flex items-center justify-between gap-3 rounded-xl bg-muted px-3 py-2 text-sm"
                      >
                        <span className="font-medium">{a.itemName}</span>
                        {a.quantity != null && (
                          <span className="num text-muted-foreground">{num(n(a.quantity), 2)}</span>
                        )}
                        <StatusBadge status={statusKey(a.kind)} label={statusLabel(a.kind, t)} />
                      </li>
                    ))}
                    {m.nearExpiryItems.slice(0, 4).map((x) => (
                      <li
                        key={x.batchId}
                        className="flex items-center justify-between gap-3 rounded-xl bg-warning-soft px-3 py-2 text-sm"
                      >
                        <span className="font-medium">{x.itemName}</span>
                        <span className="num text-muted-foreground">{date(x.expiryDate)}</span>
                        <StatusBadge status="near_expiry" />
                      </li>
                    ))}
                  </ul>
                )}
              </Section>

              <Section
                className="xl:col-span-12"
                collapseId="owner-insights"
                icon={Sparkles}
                title={t("AI business insights", "رؤى الأعمال الذكية")}
                actions={
                  <Button asChild size="sm" variant="ghost">
                    <Link to="/owner/insights">
                      {t("All insights", "كل الرؤى")}
                      <ArrowRight className="size-3.5 flip-rtl" />
                    </Link>
                  </Button>
                }
              >
                {(insightsQ.data?.cards.length ?? 0) === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    {insightsQ.data?.reason ?? t("Not enough data yet", "لا توجد بيانات كافية بعد")}
                  </p>
                ) : (
                  <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {insightsQ.data!.cards.slice(0, 3).map((c, k) => (
                      <InsightCard key={k} insight={c} compact delay={k * 70} />
                    ))}
                  </div>
                )}
              </Section>

              <Section
                className="xl:col-span-8"
                collapseId="owner-activity"
                icon={History}
                title={t("Recent orders", "أحدث الطلبات")}
                description={branchName}
                actions={
                  <Button asChild size="sm" variant="ghost">
                    <Link to="/owner/orders">
                      {t("All orders", "كل الطلبات")}
                      <ArrowRight className="size-3.5 flip-rtl" />
                    </Link>
                  </Button>
                }
              >
                {recentOrders.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    {t("No orders yet", "لا طلبات بعد")}
                  </p>
                ) : (
                  <ul className="divide-y divide-border">
                    {recentOrders.map((o) => (
                      <li key={o.id} className="flex flex-wrap items-center gap-3 py-2.5 text-sm">
                        <Link
                          to="/owner/orders"
                          search={{ order: o.id }}
                          className="num font-bold text-secondary hover:underline"
                        >
                          #{n(o.orderNumber)}
                        </Link>
                        {o.tableNumber != null && (
                          <span className="text-muted-foreground">
                            {t("Table", "طاولة")} {n(o.tableNumber)}
                          </span>
                        )}
                        <span className="flex-1 truncate text-muted-foreground">
                          {o.items.map((i) => `${n(i.quantity)}× ${i.productName}`).join(", ")}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {relative(o.submittedAt)}
                        </span>
                        <StatusBadge
                          status={statusKey(o.status)}
                          label={statusLabel(o.status, t)}
                        />
                        <span className="num font-semibold">{money(n(o.totalAmount))}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </Section>
              <Section
                className="xl:col-span-4"
                collapseId="owner-branches"
                icon={Store}
                title={t("Branch performance", "أداء الفروع")}
                description={rangeLabel}
              >
                {branches.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    {t("No branches yet", "لا فروع بعد")}
                  </p>
                ) : (
                  <BarList
                    items={branches.map((b) => ({
                      label: b.name,
                      value: n(branchDash.byBranch.get(b.id)?.metrics.sales),
                      sub: `${num(n(branchDash.byBranch.get(b.id)?.metrics.orders))} ${t("orders", "طلب")}`,
                    }))}
                    fmt={(x) => money(x)}
                  />
                )}
                <div className="mt-4 grid grid-cols-2 gap-2">
                  <ModuleLink
                    to="/owner/menu"
                    label={t("Edit menu", "تعديل القائمة")}
                    icon={PackagePlus}
                  />
                  <ModuleLink
                    to="/owner/tables"
                    label={t("Print table QR codes", "طباعة أكواد الطاولات")}
                    icon={QrCode}
                  />
                  <ModuleLink
                    to="/owner/staff"
                    label={t("Invite your staff", "دعوة فريقك")}
                    icon={Users}
                  />
                  <ModuleLink
                    to="/owner/wifi"
                    label={t("Set your WiFi policy", "ضبط سياسة الواي فاي")}
                    icon={Wifi}
                  />
                </div>
              </Section>
            </div>
          </>
        )}
      </QueryState>
      {dashQ.data && n(dashQ.data.metrics.orders) === 0 && (
        <p className="mt-4 flex items-center gap-2 text-sm text-muted-foreground">
          <X className="hidden" />
          {t(
            "Sales, payments and insights appear here as soon as guests start ordering.",
            "تظهر المبيعات والمدفوعات والرؤى هنا بمجرد بدء طلبات الضيوف.",
          )}
        </p>
      )}
    </>
  );
}

function ModuleLink({ to, label, icon: Icon }: { to: string; label: string; icon: typeof Wifi }) {
  return (
    <Link
      to={to as "/owner"}
      className="hover-lift flex items-center gap-2 rounded-xl border border-border p-3 text-sm font-medium"
    >
      <Icon className="size-4 shrink-0 text-secondary" />
      <span className="truncate">{label}</span>
    </Link>
  );
}
