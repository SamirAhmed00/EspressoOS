import { useState } from "react";
import { Banknote, CheckCircle2, CreditCard, ReceiptText, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { StatusBadge } from "@/components/app/StatusBadge";
import { useI18n } from "@/lib/i18n";
import { tapi, tapiBlob } from "@/lib/api/client";
import {
  idemHeaders,
  listAll,
  listByBranches,
  n,
  statusKey,
  statusLabel,
  tget,
  tpost,
  useTMutation,
  useTQuery,
  type BillDetail,
  type BillListItem,
  type Branch,
  type PaymentItem,
} from "@/components/owner/api";
import { ReceiptView } from "./Receipt";
import { cn } from "@/lib/utils";

/**
 * Bill settlement used by owner and captain. Order state and payment state stay separate.
 * Backend order feed items carry no billId, so when only orderId is given we resolve the
 * bill by scanning the branch's bills (open first, then closed) for a matching order id.
 */
export function BillPanel({
  billId,
  orderId,
  branchId,
  canRecord = true,
}: {
  billId?: string;
  orderId?: string;
  branchId?: string;
  canRecord?: boolean;
}) {
  const { t, money, relative } = useI18n();
  const [amount, setAmount] = useState("");
  const [closeReason, setCloseReason] = useState("");
  const [err, setErr] = useState("");
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [closeOpen, setCloseOpen] = useState(false);
  const [rejectPay, setRejectPay] = useState<PaymentItem | null>(null);
  const [rejectPayReason, setRejectPayReason] = useState("");

  const billQ = useTQuery<BillDetail | null>(
    ["owner", "bill", billId ?? orderId, branchId ?? "any"],
    async () => {
      if (billId) return tapi<BillDetail>(`/bills/${billId}`);
      if (!orderId) return null;
      const branchIds = branchId
        ? [branchId]
        : (await listAll<Branch>("/branches")).map((b) => b.id);
      const BATCH = 6;
      for (const status of ["Open", "Closed"]) {
        const bills = await listByBranches<BillListItem>("/bills", branchIds, { Status: status });
        const candidates = bills.slice(0, 60);
        for (let i = 0; i < candidates.length; i += BATCH) {
          const details = await Promise.all(
            candidates.slice(i, i + BATCH).map((b) => tapi<BillDetail>(`/bills/${b.id}`)),
          );
          const match = details.find((detail) =>
            detail.groups.some((g) => g.orders.some((o) => o.id === orderId)),
          );
          if (match) return match;
        }
      }
      return null;
    },
    { enabled: !!(billId || orderId), refetchInterval: billId ? 15_000 : false },
  );

  const bill = billQ.data ?? undefined;
  const paymentsQ = useTQuery<PaymentItem[]>(
    ["owner", "bill-payments", bill?.id],
    () => listAll<PaymentItem>("/payments", { BranchId: bill!.branchId, BillId: bill!.id }),
    { enabled: !!bill, refetchInterval: 15_000 },
  );
  const invalidate = [
    ["owner", "bill"],
    ["owner", "bill-payments"],
    ["owner", "payments"],
    ["owner", "bills"],
    ["owner", "orders"],
  ];
  const recordCash = useTMutation(
    (amt: number) =>
      tpost(
        `/bills/${bill!.id}/payments/cash`,
        { amount: amt, orderId: orderId ?? null },
        idemHeaders(),
      ),
    { invalidate, success: t("Cash received and confirmed", "تم استلام وتأكيد النقدية") },
  );
  const confirm = useTMutation(
    (p: { payment: PaymentItem; amt: number }) =>
      tpost(`/payments/${p.payment.id}/confirm`, { amount: p.amt }),
    { invalidate, success: t("Payment confirmed", "تم تأكيد الدفع") },
  );
  const reject = useTMutation(
    (p: { payment: PaymentItem; reason: string }) =>
      tpost(`/payments/${p.payment.id}/reject`, { reason: p.reason }),
    {
      invalidate,
      success: t("Payment rejected", "تم رفض الدفع"),
    },
  );
  const close = useTMutation(
    () =>
      tpost(`/bills/${bill!.id}/close`, {
        // Backend requires a reason (3-256 chars) when money is still owed.
        reason: closeReason.trim() || null,
      }),
    {
      invalidate,
      success: t("Bill closed", "تم إغلاق الفاتورة"),
    },
  );

  if (billQ.isLoading)
    return <div className="skeleton-shimmer h-40 rounded-2xl" aria-busy="true" />;
  if (billQ.error)
    return (
      <p className="text-sm text-destructive" role="alert">
        {billQ.error.message}
      </p>
    );
  if (!bill)
    return (
      <p className="text-sm text-muted-foreground">
        {t("No bill found for this order yet.", "لا توجد فاتورة لهذا الطلب بعد.")}
      </p>
    );

  const total = n(bill.totalAmount),
    paid = n(bill.paidAmount),
    remaining = n(bill.remainingAmount);
  const fullyPaid = remaining <= 0 && total > 0;
  const state =
    statusKey(bill.status) === "closed"
      ? "closed"
      : fullyPaid
        ? "fully_paid"
        : paid > 0
          ? "partial"
          : "unpaid";
  const payments = paymentsQ.data ?? [];

  const record = () => {
    const amt = Number(amount || remaining);
    if (!amt || amt <= 0) {
      setErr(t("Enter an amount greater than zero.", "أدخل مبلغًا أكبر من صفر."));
      return;
    }
    if (amt > remaining + 0.001) {
      setErr(
        t(
          `Amount exceeds the remaining ${money(remaining)}.`,
          `المبلغ يتجاوز المتبقي ${money(remaining)}.`,
        ),
      );
      return;
    }
    setErr("");
    recordCash.mutate(amt, { onSuccess: () => setAmount("") });
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="font-bold">
          {t("Bill", "الفاتورة")}{" "}
          <span className="num text-xs font-normal text-muted-foreground" dir="ltr">
            {bill.publicReference}
          </span>
        </p>
        <div className="flex gap-1.5">
          <StatusBadge
            status={state}
            label={statusLabel(state === "closed" ? "Closed" : state, t)}
          />
          {bill.settlementType && (
            <StatusBadge
              status={statusKey(bill.settlementType)}
              label={statusLabel(bill.settlementType, t)}
            />
          )}
        </div>
      </div>
      <dl className="grid grid-cols-3 gap-2 text-center">
        {[
          [t("Total", "الإجمالي"), total],
          [t("Paid", "المدفوع"), paid],
          [t("Remaining", "المتبقي"), remaining],
        ].map(([l, v], i) => (
          <div
            key={i}
            className={cn(
              "rounded-xl p-3",
              i === 2 && (v as number) > 0 ? "bg-warning-soft" : "bg-muted",
            )}
          >
            <dt className="text-[11px] text-muted-foreground">{l}</dt>
            <dd className="num mt-0.5 font-bold">{money(v as number)}</dd>
          </div>
        ))}
      </dl>
      {bill.groups.length > 0 && (
        <ul className="space-y-1.5 text-sm">
          {bill.groups.map((g, i) => (
            <li key={i} className="flex items-center justify-between gap-2 rounded-xl border p-3">
              <span className="font-semibold">{g.guestDisplayName || t("Guest", "ضيف")}</span>
              <span className="num text-muted-foreground">
                {money(n(g.paidAmount))} / {money(n(g.totalAmount))}
              </span>
            </li>
          ))}
        </ul>
      )}
      {payments.length > 0 && (
        <ul className="space-y-2">
          {payments.map((p) => {
            const pending = statusKey(p.status) === "pending_review";
            const isCash = statusKey(p.method) === "cash";
            return (
              <li
                key={p.id}
                className="row-in flex flex-wrap items-center gap-2 rounded-xl border p-3 text-sm"
              >
                {isCash ? (
                  <Banknote className="size-4 text-secondary" />
                ) : (
                  <CreditCard className="size-4 text-info" />
                )}
                <span className="font-semibold">{statusLabel(p.method, t)}</span>
                <span className="num">{money(n(p.amount))}</span>
                {p.claimedAmount != null && n(p.claimedAmount) !== n(p.amount) && (
                  <span className="num text-xs text-muted-foreground">
                    {t("claimed", "المُدّعى")} {money(n(p.claimedAmount))}
                  </span>
                )}
                <span className="text-xs text-muted-foreground">{relative(p.createdAt)}</span>
                <span className="ms-auto">
                  <StatusBadge status={statusKey(p.status)} label={statusLabel(p.status, t)} />
                </span>
                {!isCash && (
                  <Button size="sm" variant="ghost" onClick={async () => {
                    try {
                      const blob = await tapiBlob(`/payments/${p.id}/proof`);
                      window.open(URL.createObjectURL(blob), "_blank", "noopener");
                    } catch { toast.error(t("No proof image for this payment.", "لا توجد صورة إثبات لهذه الدفعة.")); }
                  }}>
                    {t("View proof", "عرض الإثبات")}
                  </Button>
                )}
                {canRecord && pending && (
                  <span className="flex w-full gap-2 sm:w-auto">
                    <Button
                      size="sm"
                      variant="success"
                      disabled={confirm.isPending || remaining <= 0.001}
                      title={remaining <= 0.001 ? t("Bill already settled — reject this duplicate proof instead", "الفاتورة اتسددت خلاص — ارفض إثبات الدفع المكرر ده بدل التأكيد") : undefined}
                      onClick={() => {
                        const claimed = n(p.claimedAmount ?? p.amount);
                        const amt = Math.min(claimed || remaining, remaining);
                        if (amt <= 0) { setErr(t("Bill already settled. Reject this duplicate payment proof.", "الفاتورة اتسددت خلاص. ارفض إثبات الدفع المكرر ده.")); return; }
                        confirm.mutate({ payment: p, amt });
                      }}
                    >
                      <CheckCircle2 />
                      {t("Confirm received", "تأكيد الاستلام")}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-destructive"
                      disabled={reject.isPending}
                      onClick={() => { setRejectPay(p); setRejectPayReason(""); }}
                    >
                      <XCircle />
                      {t("Reject", "رفض")}
                    </Button>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {canRecord && remaining > 0 && statusKey(bill.status) !== "closed" && (
        <div className="rounded-xl bg-tint p-3">
          <p className="mb-2 text-xs font-semibold text-muted-foreground">
            {t("Record a cash payment (manual entry)", "تسجيل دفعة نقدية (إدخال يدوي)")}
          </p>
          <div className="flex flex-wrap gap-2">
            <Input
              type="number"
              inputMode="decimal"
              min={0}
              placeholder={String(remaining)}
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                setErr("");
              }}
              className="h-9 w-28 flex-1"
              aria-label={t("Amount", "المبلغ")}
            />
            <Button size="sm" className="h-9" disabled={recordCash.isPending} onClick={record}>
              {t("Record cash", "تسجيل نقدي")}
            </Button>
          </div>
          {err && <p className="row-in mt-1.5 text-xs text-destructive">{err}</p>}
          <p className="mt-2 text-[11px] text-muted-foreground">
            {t(
              "Online payments arrive as guest payment proofs — confirm or reject them above, optionally typing the received amount first. No payment provider is connected yet.",
              "المدفوعات الأونلاين تصل كإثباتات دفع من الضيف — أكدها أو ارفضها أعلاه، ويمكنك كتابة المبلغ المستلم أولًا. لا يوجد مزود دفع متصل بعد.",
            )}
          </p>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          disabled={!fullyPaid && !bill.receiptId}
          onClick={() => setReceiptOpen(true)}
        >
          <ReceiptText />
          {fullyPaid || bill.receiptId
            ? t("View receipt", "عرض الإيصال")
            : t("Receipt after full payment", "الإيصال بعد السداد الكامل")}
        </Button>
        {canRecord && statusKey(bill.status) !== "closed" && (
          <Button variant="ghost" size="sm" disabled={close.isPending} onClick={() => setCloseOpen(true)}>
            {t("Close bill", "إغلاق الفاتورة")}
          </Button>
        )}
      </div>
      <Dialog open={closeOpen} onOpenChange={setCloseOpen}>
        <DialogContent className="rounded-2xl sm:max-w-md">
          <DialogHeader className="text-start">
            <DialogTitle>{t("Close this bill?", "إغلاق الفاتورة دي؟")}</DialogTitle>
            <DialogDescription>
              {remaining > 0.001
                ? t(`There is still ${money(remaining)} unpaid. A reason is required and will be saved on the bill.`, `لسه في ${money(remaining)} غير مدفوعة. السبب مطلوب وهيتسجل على الفاتورة.`)
                : t("The bill is fully paid. You can add a closing note if you want.", "الفاتورة مدفوعة بالكامل. تقدر تضيف ملاحظة إغلاق لو حابب.")}
            </DialogDescription>
          </DialogHeader>
          <div>
            <label className="mb-1.5 block text-sm font-semibold" htmlFor="close-reason">
              {t("Closing reason", "سبب الإغلاق")}{remaining > 0.001 ? " *" : ""}
            </label>
            <Textarea id="close-reason" value={closeReason} onChange={(e) => setCloseReason(e.target.value)} maxLength={256}
              placeholder={t("e.g. Guest left, settled in cash outside the system…", "مثال: الضيف مشي، اتسددت نقدي خارج السيستم…")} />
            {remaining > 0.001 && <p className="mt-1 text-[11px] text-muted-foreground">{t("Required, 3–256 characters.", "مطلوب، من 3 لـ 256 حرف.")}</p>}
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setCloseOpen(false)}>{t("Cancel", "إلغاء")}</Button>
            <Button variant="destructive" disabled={close.isPending || (remaining > 0.001 && closeReason.trim().length < 3)}
              onClick={() => close.mutate(undefined, { onSuccess: () => { setCloseOpen(false); setCloseReason(""); } })}>
              {t("Close bill", "إغلاق الفاتورة")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={!!rejectPay} onOpenChange={(o) => !o && setRejectPay(null)}>
        <DialogContent className="rounded-2xl sm:max-w-md">
          <DialogHeader className="text-start">
            <DialogTitle>{t("Reject this payment?", "رفض الدفعة دي؟")}</DialogTitle>
            <DialogDescription>{t("The reason is saved on the payment.", "السبب هيتسجل على الدفعة.")}</DialogDescription>
          </DialogHeader>
          <div>
            <label className="mb-1.5 block text-sm font-semibold" htmlFor="reject-pay-reason">{t("Rejection reason", "سبب الرفض")} *</label>
            <Textarea id="reject-pay-reason" value={rejectPayReason} onChange={(e) => setRejectPayReason(e.target.value)} maxLength={256}
              placeholder={t("e.g. Duplicate proof, amount doesn't match…", "مثال: إثبات مكرر، المبلغ مش مطابق…")} />
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setRejectPay(null)}>{t("Cancel", "إلغاء")}</Button>
            <Button variant="destructive" disabled={reject.isPending || rejectPayReason.trim().length < 3}
              onClick={() => rejectPay && reject.mutate({ payment: rejectPay, reason: rejectPayReason.trim() }, { onSuccess: () => setRejectPay(null) })}>
              {t("Reject payment", "رفض الدفعة")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={receiptOpen} onOpenChange={setReceiptOpen}>
        <DialogContent className="max-h-[92vh] overflow-y-auto rounded-2xl sm:max-w-md">
          <DialogHeader className="text-start">
            <DialogTitle>{t("Digital receipt", "الإيصال الرقمي")}</DialogTitle>
          </DialogHeader>
          <ReceiptView billId={bill.id} />
        </DialogContent>
      </Dialog>
    </div>
  );
}
