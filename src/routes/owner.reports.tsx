import { useCallback, useMemo } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Banknote, ClipboardList, Coins, Download, Receipt, XCircle } from "lucide-react";
import { toast } from "sonner";
import { PageHeader, Section } from "@/components/app/PageHeader";
import { StatCard } from "@/components/app/StatCard";
import { StatusBadge } from "@/components/app/StatusBadge";
import { BarList, BarsChart, DonutChart, TrendChart } from "@/components/app/Charts";
import { QueryState } from "@/components/owner/QueryState";
import { RangeTabs } from "@/components/owner/RangeTabs";
import { downloadCsv } from "@/components/owner/csv";
import { useOwnerScope, useRange, ymd } from "@/components/owner/scope";
import { useBranchDashboards, useDashboard, useDashboardTrend } from "@/components/owner/dashboard";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useI18n } from "@/lib/i18n";
import {
  listAll,
  listByBranches,
  n,
  statusKey,
  statusLabel,
  useTQuery,
  type BillListItem,
  type OrderItem,
  type PaymentItem,
} from "@/components/owner/api";

export const Route = createFileRoute("/owner/reports")({ component: ReportsPage });

interface StockRow {
  itemId: string;
  branchId: string;
  remainingQuantity: number | string;
  nearestExpiryDate?: string | null;
}
interface ItemRow {
  id: string;
  name: string;
  unit: string;
  lowStockThreshold: number | string;
  status: string;
}
interface AlertRow {
  id: string;
  itemName: string;
  kind: string;
  state: string;
  quantity?: number | string | null;
  expiryDate?: string | null;
}
interface IssuedRow {
  packageName: string;
  status: string;
}

function ReportsPage() {
  const { t, money, num, pct, dayMonth, hourLabel, dateTime, date } = useI18n();
  const { branches, branchId, scopeBranchIds } = useOwnerScope();
  const { key, range, custom, setKey, setCustom } = useRange("30d", "owner-reports-range");
  const dashQ = useDashboard(range, branchId);
  const trend = useDashboardTrend(range, branchId);
  const branchDash = useBranchDashboards(
    range,
    branches.map((b) => b.id),
  );
  const ordersQ = useTQuery<OrderItem[]>(
    ["owner", "orders", branchId ?? "all"],
    () => listByBranches<OrderItem>("/orders", scopeBranchIds),
    { enabled: scopeBranchIds.length > 0 },
  );
  const paymentsQ = useTQuery<PaymentItem[]>(
    ["owner", "payments", branchId ?? "all"],
    () => listByBranches<PaymentItem>("/payments", scopeBranchIds),
    { enabled: scopeBranchIds.length > 0 },
  );
  const billsQ = useTQuery<BillListItem[]>(
    ["owner", "bills", branchId ?? "all", "all"],
    () => listByBranches<BillListItem>("/bills", scopeBranchIds),
    { enabled: scopeBranchIds.length > 0 },
  );
  const issuedQ = useTQuery<IssuedRow[]>(["owner", "wifi-issued", branchId ?? "all"], () =>
    listAll<IssuedRow>("/wifi/issued", branchId ? { BranchId: branchId } : {}),
  );
  const itemsQ = useTQuery<ItemRow[]>(["owner", "inventory-items"], () =>
    listAll<ItemRow>("/inventory"),
  );
  const stockQ = useTQuery<StockRow[]>(
    ["owner", "inventory-stock-all", scopeBranchIds.join(",")],
    async () => {
      const per = await Promise.all(
        scopeBranchIds.map((id) =>
          listAll<StockRow>("/inventory/stock", { BranchId: id }).catch(() => []),
        ),
      );
      return per.flat();
    },
    { enabled: scopeBranchIds.length > 0 },
  );
  const alertsQ = useTQuery<AlertRow[]>(["owner", "inventory-alerts", branchId ?? "all"], () =>
    listAll<AlertRow>("/inventory/alerts", {
      ...(branchId ? { BranchId: branchId } : {}),
      State: "Open",
    }),
  );

  const m = dashQ.data?.metrics;
  const inRange = useCallback(
    (iso: string) => {
      const ms = new Date(iso).getTime();
      return ms >= range.from && ms <= range.to;
    },
    [range.from, range.to],
  );

  const orders = useMemo(
    () => (ordersQ.data ?? []).filter((o) => inRange(o.submittedAt)),
    [ordersQ.data, inRange],
  );
  const payments = useMemo(
    () => (paymentsQ.data ?? []).filter((p) => inRange(p.createdAt)),
    [paymentsQ.data, inRange],
  );
  const bills = useMemo(
    () => (billsQ.data ?? []).filter((b) => inRange(b.openedAt)),
    [billsQ.data, inRange],
  );
  const statusCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const o of orders) map.set(o.status, (map.get(o.status) ?? 0) + 1);
    return [...map.entries()].sort((a, b) => b[1] - a[1]);
  }, [orders]);
  const sourceCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const o of orders) map.set(o.serviceType, (map.get(o.serviceType) ?? 0) + 1);
    return [...map.entries()];
  }, [orders]);
  const rejected = orders.filter((o) => statusKey(o.status) === "rejected").length;
  const wifiByPackage = useMemo(() => {
    const map = new Map<string, number>();
    for (const x of issuedQ.data ?? []) map.set(x.packageName, (map.get(x.packageName) ?? 0) + 1);
    return [...map.entries()].map(([label, value]) => ({ label, value }));
  }, [issuedQ.data]);
  const wifiRate = m?.wifiAttachRate.rate == null ? null : n(m.wifiAttachRate.rate);
  const branchName = branchId
    ? (branches.find((b) => b.id === branchId)?.name ?? "")
    : t("All branches", "كل الفروع");

  const exportCsv = () => {
    const rows: (string | number)[][] = [
      ["date", "sales", "orders", "collected"],
      ...trend.points.map((p) => [ymd(p.t), p.sales, p.orders, p.collected]),
      [],
      ["branch", "sales", "orders", "average_order_value", "collected"],
      ...branches.map((b) => {
        const d = branchDash.byBranch.get(b.id)?.metrics;
        return [b.name, n(d?.sales), n(d?.orders), n(d?.averageOrderValue), n(d?.collected)];
      }),
      [],
      ["product", "quantity", "sales"],
      ...(m?.bestSellersBySales ?? []).map((p) => [p.name, n(p.quantity), n(p.sales)]),
    ];
    downloadCsv(`cafehub-report-${ymd(range.from)}-${ymd(range.to)}.csv`, rows);
    toast.success(t(`Exported ${rows.length} rows`, `تم تصدير ${rows.length} صف`));
  };

  return (
    <>
      <PageHeader
        title={t("Reports", "التقارير")}
        description={t(
          "Sales are gross order totals, not net profit.",
          "المبيعات إجمالي الطلبات، وليست صافي ربح.",
        )}
        actions={
          <>
            <RangeTabs value={key} onChange={setKey} custom={custom} onCustom={setCustom} />
            <Button variant="outline" onClick={exportCsv}>
              <Download />
              {t("Export CSV", "تصدير CSV")}
            </Button>
          </>
        }
      />
      <p className="mb-4 text-sm text-muted-foreground">
        {date(range.from)} – {date(range.to)} · {branchName}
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
                label={t("Gross sales", "إجمالي المبيعات")}
                value={n(m.sales)}
                format={(x) => money(x)}
              />
              <StatCard
                icon={ClipboardList}
                label={t("Orders", "الطلبات")}
                value={n(m.orders)}
                format={(x) => num(x)}
                delay={60}
              />
              <StatCard
                icon={Receipt}
                label={t("Average order value", "متوسط قيمة الطلب")}
                value={n(m.averageOrderValue)}
                format={(x) => money(x)}
                delay={120}
              />
              <StatCard
                icon={Banknote}
                label={t("Collected", "المحصّل")}
                value={n(m.collected)}
                format={(x) => money(x)}
                delay={180}
              />
            </div>
            <Tabs defaultValue="sales" className="mt-6">
              <div className="-mx-1 mb-4 overflow-x-auto px-1">
                <TabsList className="rounded-xl">
                  {(
                    [
                      ["sales", t("Sales", "المبيعات")],
                      ["orders", t("Orders", "الطلبات")],
                      ["payments", t("Payments", "المدفوعات")],
                      ["products", t("Products", "المنتجات")],
                      ["branches", t("Branches", "الفروع")],
                      ["wifi", "WiFi"],
                      ["inventory", t("Inventory", "المخزون")],
                    ] as const
                  ).map(([v, l]) => (
                    <TabsTrigger key={v} value={v}>
                      {l}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </div>
              <TabsContent value="sales" className="grid gap-6 xl:grid-cols-2">
                <Section title={t("Gross sales trend", "اتجاه إجمالي المبيعات")}>
                  <TrendChart
                    data={trend.points}
                    dataKey="sales"
                    xKey="t"
                    fmt={(x) => money(x)}
                    xFmt={(x) => dayMonth(Number(x))}
                  />
                </Section>
                <Section title={t("Orders by hour", "الطلبات حسب الساعة")}>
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
                    />
                  )}
                </Section>
              </TabsContent>
              <TabsContent value="orders" className="grid gap-6 xl:grid-cols-3">
                <Section title={t("Order states", "حالات الطلبات")}>
                  {statusCounts.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      {t("No orders in this period.", "لا طلبات في هذه الفترة.")}
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {statusCounts.map(([s, c]) => (
                        <li
                          key={s}
                          className="flex items-center justify-between rounded-xl bg-muted px-3 py-2"
                        >
                          <StatusBadge status={statusKey(s)} label={statusLabel(s, t)} />
                          <span className="num font-bold">{num(c)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </Section>
                <Section title={t("Order source", "مصدر الطلب")}>
                  {sourceCounts.length === 0 ? (
                    <p className="text-sm text-muted-foreground">—</p>
                  ) : (
                    <DonutChart
                      data={sourceCounts.map(([name, value]) => ({ name, value }))}
                      fmt={(x) => num(x)}
                    />
                  )}
                </Section>
                <Section title={t("Rejections", "الرفض")}>
                  <div className="flex items-center gap-3">
                    <XCircle className="size-8 text-destructive" />
                    <div>
                      <p className="num text-2xl font-bold">{num(rejected)}</p>
                      <p className="text-sm text-muted-foreground">
                        {pct(orders.length ? (rejected / orders.length) * 100 : 0)}{" "}
                        {t("of submitted orders", "من الطلبات المرسلة")}
                      </p>
                    </div>
                  </div>
                </Section>
              </TabsContent>
              <TabsContent value="payments" className="grid gap-6 xl:grid-cols-2">
                <Section title={t("Confirmed by method", "المؤكد حسب الطريقة")}>
                  <DonutChart
                    data={[
                      { name: t("Cash", "نقدي"), value: n(m.paymentSplit.cash) },
                      { name: t("Online", "أونلاين"), value: n(m.paymentSplit.online) },
                    ]}
                    fmt={(x) => money(x)}
                  />
                </Section>
                <Section title={t("Bill settlement", "تسوية الفواتير")}>
                  <ul className="space-y-2 text-sm">
                    {(
                      [
                        [
                          t("Open bills", "فواتير مفتوحة"),
                          bills.filter((b) => statusKey(b.status) === "open").length,
                        ],
                        [
                          t("Closed bills", "فواتير مغلقة"),
                          bills.filter((b) => statusKey(b.status) === "closed").length,
                        ],
                      ] as const
                    ).map(([label, c]) => (
                      <li
                        key={label}
                        className="flex items-center justify-between rounded-xl bg-muted px-3 py-2"
                      >
                        <span>{label}</span>
                        <span className="num font-bold">
                          {num(c)} {t("bills", "فاتورة")}
                        </span>
                      </li>
                    ))}
                    <li className="flex items-center justify-between rounded-xl bg-warning-soft px-3 py-2">
                      <span>{t("Outstanding", "المستحق")}</span>
                      <span className="num font-bold">
                        {money(
                          bills
                            .filter((b) => statusKey(b.status) === "open")
                            .reduce((s, b) => s + n(b.remainingAmount), 0),
                        )}
                      </span>
                    </li>
                  </ul>
                </Section>
                <Section className="xl:col-span-2" title={t("Latest payments", "آخر المدفوعات")}>
                  {payments.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      {t("No payments in this period.", "لا مدفوعات في هذه الفترة.")}
                    </p>
                  ) : (
                    <ul className="divide-y divide-border">
                      {payments
                        .slice()
                        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
                        .slice(0, 12)
                        .map((p) => (
                          <li
                            key={p.id}
                            className="flex flex-wrap items-center gap-3 py-2.5 text-sm"
                          >
                            <StatusBadge
                              status={statusKey(p.method)}
                              label={statusLabel(p.method, t)}
                            />
                            <span>{branches.find((b) => b.id === p.branchId)?.name}</span>
                            <span className="num ms-auto font-semibold">{money(n(p.amount))}</span>
                            <StatusBadge
                              status={statusKey(p.status)}
                              label={statusLabel(p.status, t)}
                            />
                            <span className="num text-xs text-muted-foreground">
                              {dateTime(p.createdAt)}
                            </span>
                          </li>
                        ))}
                    </ul>
                  )}
                </Section>
              </TabsContent>
              <TabsContent value="products" className="grid gap-6 xl:grid-cols-2">
                <Section title={t("Top by sales", "الأعلى مبيعًا")}>
                  {m.bestSellersBySales.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      {t("No sales in this period", "لا مبيعات في هذه الفترة")}
                    </p>
                  ) : (
                    <BarList
                      items={m.bestSellersBySales.slice(0, 8).map((p) => ({
                        label: p.name,
                        value: n(p.sales),
                        sub: `×${n(p.quantity)}`,
                      }))}
                      fmt={(x) => money(x)}
                    />
                  )}
                </Section>
                <Section title={t("Top by quantity", "الأعلى كمية")}>
                  {m.bestSellersByQuantity.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      {t("No sales in this period", "لا مبيعات في هذه الفترة")}
                    </p>
                  ) : (
                    <BarList
                      items={m.bestSellersByQuantity.slice(0, 8).map((p) => ({
                        label: p.name,
                        value: n(p.quantity),
                        sub: money(n(p.sales)),
                      }))}
                      fmt={(x) => num(x)}
                    />
                  )}
                </Section>
              </TabsContent>
              <TabsContent value="branches">
                <Section title={t("Branch comparison", "مقارنة الفروع")}>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[640px] text-sm">
                      <thead>
                        <tr className="border-b border-border text-start text-xs text-muted-foreground">
                          <th className="py-2 pe-3 text-start font-medium">
                            {t("Branch", "الفرع")}
                          </th>
                          <th className="py-2 pe-3 text-end font-medium">
                            {t("Orders", "الطلبات")}
                          </th>
                          <th className="py-2 pe-3 text-end font-medium">
                            {t("Gross sales", "إجمالي المبيعات")}
                          </th>
                          <th className="py-2 pe-3 text-end font-medium">AOV</th>
                          <th className="py-2 text-end font-medium">{t("Collected", "المحصّل")}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {branches.map((b) => {
                          const d = branchDash.byBranch.get(b.id)?.metrics;
                          return (
                            <tr key={b.id} className="border-b border-border/70 last:border-0">
                              <td className="py-2.5 pe-3 font-semibold">{b.name}</td>
                              <td className="num py-2.5 pe-3 text-end">{num(n(d?.orders))}</td>
                              <td className="num py-2.5 pe-3 text-end font-semibold">
                                {money(n(d?.sales))}
                              </td>
                              <td className="num py-2.5 pe-3 text-end">
                                {money(n(d?.averageOrderValue))}
                              </td>
                              <td className="num py-2.5 text-end">{money(n(d?.collected))}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </Section>
              </TabsContent>
              <TabsContent value="wifi" className="grid gap-6 xl:grid-cols-2">
                <Section title={t("Packages sold", "الباقات المباعة")}>
                  {wifiByPackage.length ? (
                    <BarList items={wifiByPackage} fmt={(x) => num(x)} />
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      {t("No WiFi sales in this period.", "لا مبيعات واي فاي في هذه الفترة.")}
                    </p>
                  )}
                </Section>
                <Section title={t("Attach rate", "نسبة الإرفاق")}>
                  <p className="num text-4xl font-bold">
                    {wifiRate === null
                      ? "—"
                      : pct(Math.round(wifiRate * (wifiRate <= 1 ? 1000 : 10)) / 10)}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {m.wifiAttachRate.reason ??
                      t("of orders included a WiFi package", "من الطلبات تضمنت باقة واي فاي")}
                  </p>
                </Section>
              </TabsContent>
              <TabsContent value="inventory">
                <Section title={t("Stock & alerts", "المخزون والتنبيهات")}>
                  {(alertsQ.data?.length ?? 0) > 0 && (
                    <ul className="mb-4 space-y-2">
                      {alertsQ.data!.slice(0, 8).map((a) => (
                        <li
                          key={a.id}
                          className="flex items-center justify-between gap-3 rounded-xl bg-warning-soft px-3 py-2 text-sm"
                        >
                          <span className="font-medium">{a.itemName}</span>
                          {a.quantity != null && (
                            <span className="num text-muted-foreground">
                              {num(n(a.quantity), 2)}
                            </span>
                          )}
                          <StatusBadge status={statusKey(a.kind)} label={statusLabel(a.kind, t)} />
                        </li>
                      ))}
                    </ul>
                  )}
                  {(itemsQ.data?.length ?? 0) === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      {t("No inventory items", "لا توجد أصناف مخزون")}
                    </p>
                  ) : (
                    <ul className="divide-y divide-border">
                      {itemsQ.data!.map((i) => {
                        const lvl = (stockQ.data ?? [])
                          .filter((s) => s.itemId === i.id)
                          .reduce((sum, s) => sum + n(s.remainingQuantity), 0);
                        const low = lvl <= n(i.lowStockThreshold);
                        return (
                          <li
                            key={i.id}
                            className="flex items-center justify-between gap-3 py-2.5 text-sm"
                          >
                            <span className="font-medium">{i.name}</span>
                            <span className="num text-muted-foreground">
                              {num(lvl, 2)} {i.unit}
                            </span>
                            <StatusBadge status={low ? "low" : "ok"} />
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </Section>
              </TabsContent>
            </Tabs>
          </>
        )}
      </QueryState>
    </>
  );
}
