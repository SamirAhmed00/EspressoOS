import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  Banknote,
  CheckCircle2,
  CreditCard,
  Eye,
  Printer,
  Receipt as ReceiptIcon,
  RotateCcw,
  Wallet,
  XCircle,
} from "lucide-react";
import { PageHeader, Section } from "@/components/app/PageHeader";
import { StatCard } from "@/components/app/StatCard";
import { StatusBadge } from "@/components/app/StatusBadge";
import { SearchInput } from "@/components/app/SearchInput";
import { EmptyState } from "@/components/app/EmptyState";
import { Pager, usePaged } from "@/components/app/Pager";
import { Field } from "@/components/app/Field";
import { QueryState } from "@/components/owner/QueryState";
import { PaymentSettingsSection } from "@/components/owner/PaymentSettingsSection";
import { ReceiptView } from "@/components/orders/Receipt";
import { RangeTabs } from "@/components/owner/RangeTabs";
import { useOwnerScope, useRange, ymd, apiEndYmd } from "@/components/owner/scope";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useI18n } from "@/lib/i18n";
import { tapi } from "@/lib/api/client";
import {
  listAll,
  listByBranches,
  n,
  qs,
  statusKey,
  statusLabel,
  tpost,
  useTMutation,
  useTQuery,
  type BillListItem,
  type DashboardResponse,
  type PaymentItem,
} from "@/components/owner/api";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/owner/payments")({
  head: () => ({
    meta: [
      { title: "Bills, payments & receipts | EspressoOS" },
      {
        name: "description",
        content: "Payment ledger, digital receipts and branch print status for your café.",
      },
      { property: "og:title", content: "Bills, payments & receipts | EspressoOS" },
      {
        property: "og:description",
        content: "Payment ledger, digital receipts and branch print status for your café.",
      },
    ],
  }),
  component: OwnerPayments,
});

const invalidatePayments = [
  ["owner", "payments"],
  ["owner", "bills"],
  ["owner", "bill"],
  ["owner", "bill-payments"],
  ["owner", "dashboard"],
];

function usePayments() {
  const { branchId, scopeBranchIds } = useOwnerScope();
  return useTQuery<PaymentItem[]>(
    ["owner", "payments", branchId ?? "all"],
    () => listByBranches<PaymentItem>("/payments", scopeBranchIds),
    { enabled: scopeBranchIds.length > 0, refetchInterval: 15_000 },
  );
}
function useBills(status?: string) {
  const { branchId, scopeBranchIds } = useOwnerScope();
  return useTQuery<BillListItem[]>(
    ["owner", "bills", branchId ?? "all", status ?? "all"],
    () => listByBranches<BillListItem>("/bills", scopeBranchIds, status ? { Status: status } : {}),
    { enabled: scopeBranchIds.length > 0, refetchInterval: 15_000 },
  );
}

function OwnerPayments() {
  const { t, money, num } = useI18n();
  const { branchId } = useOwnerScope();
  const { key, setKey, range, custom, setCustom } = useRange("7d", "owner-payments-range");
  const dashQ = useTQuery<DashboardResponse>(
    ["owner", "dashboard", ymd(range.from), ymd(range.to), branchId ?? "all"],
    () =>
      tapi<DashboardResponse>(
        `/dashboard${qs({ from: ymd(range.from), to: apiEndYmd(range), branchId })}`,
      ),
  );
  const paymentsQ = usePayments();
  const openBillsQ = useBills("Open");
  const pending = (paymentsQ.data ?? []).filter((p) => statusKey(p.status) === "pending_review");
  const openBills = openBillsQ.data ?? [];
  const m = dashQ.data?.metrics;
  return (
    <>
      <PageHeader
        title={t("Bills, payments & receipts", "الفواتير والمدفوعات والإيصالات")}
        description={t(
          "Every payment record behind your bills, the receipts issued once a bill is fully paid, and paper print status per branch.",
          "كل سجل دفع خلف فواتيرك، والإيصالات الصادرة عند السداد الكامل، وحالة الطباعة لكل فرع.",
        )}
        actions={<RangeTabs value={key} onChange={setKey} custom={custom} onCustom={setCustom} />}
      />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard
          icon={Wallet}
          tone="dark"
          label={t("Confirmed collected", "المحصّل المؤكد")}
          value={n(m?.collected)}
          format={(x) => money(x)}
          hint={t(
            "Sum of confirmed Cash and Online payment records in the selected period.",
            "مجموع سجلات الدفع النقدي والأونلاين المؤكدة في الفترة المحددة.",
          )}
        />
        <StatCard
          icon={Banknote}
          label={t("Cash confirmed", "نقدي مؤكد")}
          value={n(m?.paymentSplit.cash)}
          format={(x) => money(x)}
          sub={t(
            `${pending.length} awaiting confirmation · ${money(pending.reduce((s, p) => s + n(p.claimedAmount ?? p.amount), 0))}`,
            `${pending.length} بانتظار التأكيد · ${money(pending.reduce((s, p) => s + n(p.claimedAmount ?? p.amount), 0))}`,
          )}
          delay={60}
        />
        <StatCard
          icon={CreditCard}
          label={t("Online confirmed", "أونلاين مؤكد")}
          value={n(m?.paymentSplit.online)}
          format={(x) => money(x)}
          delay={120}
        />
        <StatCard
          icon={ReceiptIcon}
          label={t("Open bills", "فواتير مفتوحة")}
          value={openBills.length}
          format={(x) => num(x)}
          sub={t(
            `${money(openBills.reduce((s, b) => s + n(b.remainingAmount), 0))} remaining`,
            `${money(openBills.reduce((s, b) => s + n(b.remainingAmount), 0))} متبقٍ`,
          )}
          delay={180}
        />
      </div>
      <Tabs defaultValue="ledger" className="mt-6">
        <div className="-mx-1 mb-4 overflow-x-auto px-1">
          <TabsList className="rounded-xl">
            <TabsTrigger value="ledger">
              <Wallet className="size-4" />
              {t("Payment ledger", "سجل المدفوعات")}
            </TabsTrigger>
            <TabsTrigger value="bills">
              <ReceiptIcon className="size-4" />
              {t("Bills", "الفواتير")}
            </TabsTrigger>
            <TabsTrigger value="receipts">
              <ReceiptIcon className="size-4" />
              {t("Receipts", "الإيصالات")}
            </TabsTrigger>
            <TabsTrigger value="print">
              <Printer className="size-4" />
              {t("Print status", "حالة الطباعة")}
            </TabsTrigger>
            <TabsTrigger value="settings">
              <CreditCard className="size-4" />
              {t("Payment settings", "إعدادات الدفع")}
            </TabsTrigger>
          </TabsList>
        </div>
        <TabsContent value="ledger">
          <Ledger from={range.from} to={range.to} />
        </TabsContent>
        <TabsContent value="bills">
          <Bills />
        </TabsContent>
        <TabsContent value="receipts">
          <Receipts from={range.from} to={range.to} />
        </TabsContent>
        <TabsContent value="print">
          <PrintStatus />
        </TabsContent>
        <TabsContent value="settings">
          <PaymentSettingsSection />
        </TabsContent>
      </Tabs>
    </>
  );
}

function Ledger({ from, to }: { from: number; to: number }) {
  const { t, money, dateTime } = useI18n();
  const { branches } = useOwnerScope();
  const paymentsQ = usePayments();
  const [q, setQ] = useState("");
  const [method, setMethod] = useState("all");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [decide, setDecide] = useState<{ p: PaymentItem; action: "confirm" | "reject" } | null>(
    null,
  );
  const methods = useMemo(
    () => [...new Set((paymentsQ.data ?? []).map((p) => p.method))],
    [paymentsQ.data],
  );
  const list = useMemo(
    () =>
      (paymentsQ.data ?? [])
        .filter((p) => {
          const ms = new Date(p.createdAt).getTime();
          return ms >= from && ms <= to;
        })
        .filter(
          (p) =>
            (method === "all" || p.method === method) &&
            (status === "all" || statusKey(p.status) === status),
        )
        .filter(
          (p) =>
            !q || `${p.id} ${p.billId} ${p.note ?? ""}`.toLowerCase().includes(q.toLowerCase()),
        )
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [paymentsQ.data, from, to, method, status, q],
  );
  const { rows, pages, page: pg } = usePaged(list, page, 12);
  const branchName = (id: string) => branches.find((b) => b.id === id)?.name ?? "";
  return (
    <Section>
      <div className="mb-4 flex flex-col gap-2 lg:flex-row lg:items-center">
        <SearchInput
          value={q}
          onChange={(v) => {
            setQ(v);
            setPage(1);
          }}
          placeholder={t("Search payments…", "ابحث في المدفوعات…")}
          className="lg:w-72"
        />
        <div className="grid grid-cols-2 gap-2 lg:flex">
          <Select
            value={method}
            onValueChange={(v) => {
              setMethod(v);
              setPage(1);
            }}
          >
            <SelectTrigger className="lg:w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("Any method", "أي طريقة")}</SelectItem>
              {methods.map((m) => (
                <SelectItem key={m} value={m}>
                  {statusLabel(m, t)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={status}
            onValueChange={(v) => {
              setStatus(v);
              setPage(1);
            }}
          >
            <SelectTrigger className="lg:w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("Any status", "أي حالة")}</SelectItem>
              {["Confirmed", "PendingReview", "Rejected"].map((s) => (
                <SelectItem key={s} value={statusKey(s)}>
                  <StatusBadge status={statusKey(s)} label={statusLabel(s, t)} />
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <QueryState
        isLoading={paymentsQ.isLoading}
        error={paymentsQ.error}
        refetch={() => void paymentsQ.refetch()}
        rows={2}
      >
        {rows.length === 0 ? (
          <EmptyState
            icon={Wallet}
            title={t("No payment records match", "لا سجلات دفع مطابقة")}
            description={t(
              "Change the filters or the date range.",
              "غيّر عوامل التصفية أو الفترة.",
            )}
          />
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-start text-xs text-muted-foreground">
                    <th className="py-2 pe-3 text-start font-medium">{t("Branch", "الفرع")}</th>
                    <th className="py-2 pe-3 text-start font-medium">{t("Method", "الطريقة")}</th>
                    <th className="py-2 pe-3 text-end font-medium">{t("Amount", "المبلغ")}</th>
                    <th className="py-2 pe-3 text-start font-medium">{t("Status", "الحالة")}</th>
                    <th className="py-2 pe-3 text-start font-medium">{t("Recorded", "التسجيل")}</th>
                    <th className="py-2 text-end font-medium">
                      <span className="sr-only">{t("Actions", "إجراءات")}</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((p) => (
                    <tr
                      key={p.id}
                      className="border-b border-border/70 transition-colors last:border-0 hover:bg-muted/50"
                    >
                      <td className="py-2.5 pe-3">{branchName(p.branchId)}</td>
                      <td className="py-2.5 pe-3">
                        <StatusBadge
                          status={statusKey(p.method)}
                          label={statusLabel(p.method, t)}
                        />
                      </td>
                      <td className="num py-2.5 pe-3 text-end font-semibold">
                        {money(n(p.amount))}
                        {p.claimedAmount != null && n(p.claimedAmount) !== n(p.amount) && (
                          <span className="block text-xs font-normal text-muted-foreground">
                            {t("claimed", "المُدّعى")} {money(n(p.claimedAmount))}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 pe-3">
                        <StatusBadge
                          status={statusKey(p.status)}
                          label={statusLabel(p.status, t)}
                        />
                      </td>
                      <td className="num py-2.5 pe-3 text-xs text-muted-foreground">
                        {dateTime(p.createdAt)}
                      </td>
                      <td className="py-2.5 text-end">
                        {statusKey(p.status) === "pending_review" && (
                          <span className="flex justify-end gap-1">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setDecide({ p, action: "confirm" })}
                            >
                              <CheckCircle2 />
                              {t("Confirm", "تأكيد")}
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-destructive"
                              onClick={() => setDecide({ p, action: "reject" })}
                            >
                              <XCircle />
                              {t("Reject", "رفض")}
                            </Button>
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="space-y-2 md:hidden">
              {rows.map((p) => (
                <li key={p.id} className="rounded-xl border border-border p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="num font-bold">{money(n(p.amount))}</span>
                    <StatusBadge status={statusKey(p.status)} label={statusLabel(p.status, t)} />
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    <StatusBadge
                      status={statusKey(p.method)}
                      label={statusLabel(p.method, t)}
                      className="me-1"
                    />
                    {branchName(p.branchId)}
                  </p>
                  <p className="num mt-1 text-xs text-muted-foreground">{dateTime(p.createdAt)}</p>
                  {statusKey(p.status) === "pending_review" && (
                    <div className="mt-2 flex gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        className="flex-1"
                        onClick={() => setDecide({ p, action: "confirm" })}
                      >
                        <CheckCircle2 />
                        {t("Confirm received", "تأكيد الاستلام")}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-destructive"
                        onClick={() => setDecide({ p, action: "reject" })}
                      >
                        {t("Reject", "رفض")}
                      </Button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
            <Pager page={pg} pages={pages} total={list.length} onPage={setPage} />
          </>
        )}
      </QueryState>
      <DecideDialog decide={decide} onClose={() => setDecide(null)} />
    </Section>
  );
}

function DecideDialog({
  decide,
  onClose,
}: {
  decide: { p: PaymentItem; action: "confirm" | "reject" } | null;
  onClose: () => void;
}) {
  const { t, money } = useI18n();
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const mutation = useTMutation(
    () =>
      decide!.action === "confirm"
        ? tpost(`/payments/${decide!.p.id}/confirm`, {
            amount: amount ? Number(amount) : null,
          })
        : tpost(`/payments/${decide!.p.id}/reject`, { reason: reason || null }),
    {
      invalidate: invalidatePayments,
      success:
        decide?.action === "confirm"
          ? t("Payment confirmed", "تم تأكيد الدفع")
          : t("Payment rejected", "تم رفض الدفع"),
    },
  );
  const p = decide?.p;
  return (
    <Dialog
      open={!!decide}
      onOpenChange={(o) => {
        if (!o) {
          onClose();
          setAmount("");
          setReason("");
        }
      }}
    >
      <DialogContent className="rounded-2xl">
        <DialogHeader className="text-start">
          <DialogTitle>
            {decide?.action === "confirm"
              ? t("Confirm this payment?", "تأكيد هذه الدفعة؟")
              : t("Reject this payment?", "رفض هذه الدفعة؟")}
          </DialogTitle>
        </DialogHeader>
        {p && (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              {decide?.action === "confirm"
                ? t(
                    `Only confirm if ${money(n(p.claimedAmount ?? p.amount))} was actually received. Type the received amount if it differs (manual entry).`,
                    `أكّد فقط إذا تم استلام ${money(n(p.claimedAmount ?? p.amount))} فعليًا. اكتب المبلغ المستلم إذا اختلف (إدخال يدوي).`,
                  )
                : t(
                    "The guest will see the payment as rejected and the bill stays open.",
                    "سيرى الضيف الدفعة مرفوضة وتبقى الفاتورة مفتوحة.",
                  )}
            </p>
            {decide?.action === "confirm" ? (
              <Field label={t("Received amount (optional)", "المبلغ المستلم (اختياري)")}>
                <Input
                  type="number"
                  inputMode="decimal"
                  min={0}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder={String(n(p.claimedAmount ?? p.amount))}
                />
              </Field>
            ) : (
              <Field label={t("Reason (optional)", "السبب (اختياري)")}>
                <Input value={reason} onChange={(e) => setReason(e.target.value)} />
              </Field>
            )}
          </div>
        )}
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose}>
            {t("Cancel", "إلغاء")}
          </Button>
          <Button
            variant={decide?.action === "reject" ? "destructive" : "default"}
            disabled={mutation.isPending}
            onClick={() =>
              mutation.mutate(undefined, {
                onSuccess: () => {
                  onClose();
                  setAmount("");
                  setReason("");
                },
              })
            }
          >
            {decide?.action === "confirm"
              ? t("Confirm received", "تأكيد الاستلام")
              : t("Reject payment", "رفض الدفعة")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Bills() {
  const { t, money, dateTime } = useI18n();
  const { branches } = useOwnerScope();
  const [status, setStatus] = useState("Open");
  const [page, setPage] = useState(1);
  const billsQ = useBills(status === "all" ? undefined : status);
  const rows = (billsQ.data ?? []).slice().sort((a, b) => b.openedAt.localeCompare(a.openedAt));
  const { rows: pageRows, pages, page: pg } = usePaged(rows, page, 12);
  const [closeReasons, setCloseReasons] = useState<Record<string, string>>({});
  const close = useTMutation(
    (b: BillListItem) =>
      tpost(`/bills/${b.id}/close`, { reason: closeReasons[b.id]?.trim() || null }),
    {
      invalidate: invalidatePayments,
      success: t("Bill closed", "تم إغلاق الفاتورة"),
    },
  );
  return (
    <Section>
      <div className="mb-4">
        <Select
          value={status}
          onValueChange={(v) => {
            setStatus(v);
            setPage(1);
          }}
        >
          <SelectTrigger className="w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="Open">{t("Open", "مفتوحة")}</SelectItem>
            <SelectItem value="Closed">{t("Closed", "مغلقة")}</SelectItem>
            <SelectItem value="all">{t("All bills", "كل الفواتير")}</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <QueryState
        isLoading={billsQ.isLoading}
        error={billsQ.error}
        refetch={() => void billsQ.refetch()}
        rows={2}
      >
        {rows.length === 0 ? (
          <EmptyState icon={ReceiptIcon} title={t("No bills", "لا توجد فواتير")} />
        ) : (
          <ul className="divide-y divide-border">
            {pageRows.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
                <span className="num font-mono text-xs" dir="ltr">
                  {b.publicReference}
                </span>
                <span>
                  {branches.find((x) => x.id === b.branchId)?.name}
                  {b.tableNumber != null && (
                    <>
                      {" "}
                      · {t("Table", "طاولة")} {n(b.tableNumber)}
                    </>
                  )}
                </span>
                <span className="num text-muted-foreground">
                  {money(n(b.paidAmount))} / {money(n(b.totalAmount))}
                </span>
                {n(b.remainingAmount) > 0 && (
                  <span className="num font-semibold text-warning">
                    {t("remaining", "متبقٍ")} {money(n(b.remainingAmount))}
                  </span>
                )}
                <span className="num text-xs text-muted-foreground">{dateTime(b.openedAt)}</span>
                <span className="ms-auto flex items-center gap-2">
                  <StatusBadge status={statusKey(b.status)} label={statusLabel(b.status, t)} />
                  {statusKey(b.status) === "open" && n(b.remainingAmount) > 0 && (
                    <Input
                      value={closeReasons[b.id] ?? ""}
                      onChange={(e) => setCloseReasons((r) => ({ ...r, [b.id]: e.target.value }))}
                      placeholder={t("Close reason (required)", "سبب الإغلاق (مطلوب)")}
                      className="h-9 w-44"
                      aria-label={t("Close reason", "سبب الإغلاق")}
                    />
                  )}
                  {statusKey(b.status) === "open" && (
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={
                        close.isPending ||
                        (n(b.remainingAmount) > 0 && (closeReasons[b.id]?.trim().length ?? 0) < 3)
                      }
                      onClick={() => close.mutate(b)}
                    >
                      {t("Close", "إغلاق")}
                    </Button>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </QueryState>
      <Pager page={pg} pages={pages} total={rows.length} onPage={setPage} />
    </Section>
  );
}

function Receipts({ from, to }: { from: number; to: number }) {
  const { t, money, dateTime } = useI18n();
  const { branches } = useOwnerScope();
  const billsQ = useBills("Closed");
  const [q, setQ] = useState("");
  const [view, setView] = useState<string | null>(null);
  const rows = (billsQ.data ?? [])
    .filter((b) => {
      const ms = new Date(b.closedAt ?? b.openedAt).getTime();
      return ms >= from && ms <= to;
    })
    .filter((b) => !q || b.publicReference.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => (b.closedAt ?? b.openedAt).localeCompare(a.closedAt ?? a.openedAt));
  return (
    <Section
      description={t(
        "A receipt is issued exactly once, when a bill becomes fully paid.",
        "يصدر الإيصال مرة واحدة عند سداد الفاتورة بالكامل.",
      )}
    >
      <SearchInput
        value={q}
        onChange={setQ}
        placeholder={t("Receipt reference…", "مرجع الإيصال…")}
        className="mb-4 sm:max-w-xs"
      />
      <QueryState
        isLoading={billsQ.isLoading}
        error={billsQ.error}
        refetch={() => void billsQ.refetch()}
        rows={2}
      >
        {rows.length === 0 ? (
          <EmptyState
            icon={ReceiptIcon}
            title={t("No receipts in this period", "لا إيصالات في هذه الفترة")}
          />
        ) : (
          <ul className="divide-y divide-border">
            {rows.slice(0, 30).map((b) => (
              <li key={b.id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-chip text-secondary">
                  <ReceiptIcon className="size-4" />
                </span>
                <span className="num font-mono text-xs" dir="ltr">
                  {b.publicReference}
                </span>
                <span className="flex-1">
                  {branches.find((x) => x.id === b.branchId)?.name}
                  {b.tableNumber != null && (
                    <>
                      {" "}
                      · {t("Table", "طاولة")} {n(b.tableNumber)}
                    </>
                  )}
                </span>
                <span className="num font-semibold">{money(n(b.totalAmount))}</span>
                <span className="num text-xs text-muted-foreground">
                  {dateTime(b.closedAt ?? b.openedAt)}
                </span>
                <Button size="sm" variant="ghost" onClick={() => setView(b.id)}>
                  <Eye />
                  {t("View", "عرض")}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </QueryState>
      <Dialog open={!!view} onOpenChange={(o) => !o && setView(null)}>
        <DialogContent className="max-h-[92vh] overflow-y-auto rounded-2xl sm:max-w-md">
          <DialogTitle className="sr-only">{t("Digital receipt", "الإيصال الرقمي")}</DialogTitle>
          {view && <ReceiptView billId={view} />}
        </DialogContent>
      </Dialog>
    </Section>
  );
}

interface PrintJob {
  id: string;
  branchId: string;
  printerId: string;
  documentType: string;
  status: string;
  attempts: number | string;
  lastErrorCode?: string | null;
  createdAt: string;
}
interface PrinterRow {
  id: string;
  name: string;
  status: string;
}
interface ConnectorRow {
  id: string;
  name: string;
  status: string;
  lastSeenAt?: string | null;
}

function PrintStatus() {
  const { t, dateTime } = useI18n();
  const { branches, scopeBranchIds } = useOwnerScope();
  const jobsQ = useTQuery<PrintJob[]>(
    ["owner", "print-jobs", scopeBranchIds.join(",")],
    async () => {
      const per = await Promise.all(
        scopeBranchIds.map((id) =>
          tapi<PrintJob[]>(`/branches/${id}/print-jobs`).catch(() => [] as PrintJob[]),
        ),
      );
      return per.flat().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },
    { enabled: scopeBranchIds.length > 0, refetchInterval: 15_000 },
  );
  const hardwareQ = useTQuery<
    Record<string, { printers: PrinterRow[]; connectors: ConnectorRow[] }>
  >(
    ["owner", "print-hardware", scopeBranchIds.join(",")],
    async () =>
      Object.fromEntries(
        await Promise.all(
          scopeBranchIds.map(
            async (id) =>
              [
                id,
                {
                  printers: await tapi<PrinterRow[]>(`/branches/${id}/printers`).catch(() => []),
                  connectors: await tapi<ConnectorRow[]>(`/branches/${id}/print-connectors`).catch(
                    () => [],
                  ),
                },
              ] as const,
          ),
        ),
      ),
    { enabled: scopeBranchIds.length > 0 },
  );
  const requeue = useTMutation(
    (j: PrintJob) => tpost(`/branches/${j.branchId}/print-jobs/${j.id}/requeue`),
    {
      invalidate: [["owner", "print-jobs"]],
      success: t("Print job requeued", "أُعيدت مهمة الطباعة للقائمة"),
    },
  );
  const cancel = useTMutation(
    (j: PrintJob) => tpost(`/branches/${j.branchId}/print-jobs/${j.id}/cancel`),
    {
      invalidate: [["owner", "print-jobs"]],
      success: t("Print job cancelled", "أُلغيت مهمة الطباعة"),
    },
  );
  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <Section
        title={t("Branch printers", "طابعات الفروع")}
        description={t(
          "Printer and connector status is reported by the devices themselves. Manage them in Printing & stations.",
          "حالة الطابعات والموصلات تبلّغها الأجهزة نفسها. أدرها من الطباعة والمحطات.",
        )}
      >
        <div className="space-y-2">
          {branches
            .filter((b) => scopeBranchIds.includes(b.id))
            .map((b) => {
              const hw = hardwareQ.data?.[b.id];
              return (
                <div key={b.id} className="rounded-xl border border-border p-3 text-sm">
                  <p className="font-semibold">{b.name}</p>
                  {(hw?.printers ?? []).map((p) => (
                    <p
                      key={p.id}
                      className="mt-1 flex items-center justify-between gap-2 text-muted-foreground"
                    >
                      <span className="flex items-center gap-1.5">
                        <Printer className="size-3.5" />
                        {p.name}
                      </span>
                      <StatusBadge status={statusKey(p.status)} label={statusLabel(p.status, t)} />
                    </p>
                  ))}
                  {(hw?.connectors ?? []).map((c) => (
                    <p
                      key={c.id}
                      className="mt-1 flex items-center justify-between gap-2 text-muted-foreground"
                    >
                      <span>{c.name}</span>
                      <StatusBadge status={statusKey(c.status)} label={statusLabel(c.status, t)} />
                    </p>
                  ))}
                  {hw && hw.printers.length === 0 && hw.connectors.length === 0 && (
                    <p className="mt-1 text-xs text-muted-foreground">
                      {t("No printers or connectors registered.", "لا طابعات أو موصلات مسجلة.")}
                    </p>
                  )}
                </div>
              );
            })}
        </div>
      </Section>
      <Section
        title={t("Recent print jobs", "أحدث مهام الطباعة")}
        description={t(
          "Paper receipts and kitchen tickets. Failed jobs can be retried.",
          "إيصالات ورقية وتذاكر مطبخ. يمكن إعادة المهام الفاشلة.",
        )}
      >
        <QueryState
          isLoading={jobsQ.isLoading}
          error={jobsQ.error}
          refetch={() => void jobsQ.refetch()}
          rows={2}
        >
          {(jobsQ.data?.length ?? 0) === 0 ? (
            <EmptyState icon={Printer} title={t("No print jobs yet", "لا مهام طباعة بعد")} />
          ) : (
            <ul className="divide-y divide-border">
              {jobsQ.data!.slice(0, 20).map((j) => (
                <li key={j.id} className={cn("flex flex-wrap items-center gap-2 py-2.5 text-sm")}>
                  <span className="flex-1">
                    {j.documentType} · {branches.find((b) => b.id === j.branchId)?.name}
                  </span>
                  <span className="num text-xs text-muted-foreground">{dateTime(j.createdAt)}</span>
                  <StatusBadge status={statusKey(j.status)} label={statusLabel(j.status, t)} />
                  {["failed", "cancelled"].includes(statusKey(j.status)) && (
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={requeue.isPending}
                      onClick={() => requeue.mutate(j)}
                    >
                      <RotateCcw />
                      {t("Retry", "إعادة")}
                    </Button>
                  )}
                  {["queued", "pending"].includes(statusKey(j.status)) && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-destructive"
                      disabled={cancel.isPending}
                      onClick={() => cancel.mutate(j)}
                    >
                      {t("Cancel", "إلغاء")}
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </QueryState>
      </Section>
    </div>
  );
}
