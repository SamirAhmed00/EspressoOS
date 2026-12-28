import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Banknote, CheckCircle2, CreditCard, Printer, ReceiptText, RotateCcw, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { StatusBadge } from "@/components/app/StatusBadge";
import { ReceiptView } from "@/components/guest/ReceiptView";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { staffApi, num, useInvalidateStaff, POLL_MS, type BillListItem } from "./api";

/** Bill settlement for captains — same card as components/orders/BillPanel,
 *  wired to the real bills/payments/print-jobs endpoints (owner group owns
 *  components/orders/*, so the staff copy lives here until they converge). */
export function StaffBillPanel({ bill, branchId, cafeName, branchName }: {
  bill: BillListItem; branchId: string; cafeName?: string; branchName?: string;
}) {
  const { t, money, relative } = useI18n();
  const invalidate = useInvalidateStaff();
  const [method, setMethod] = useState<"cash" | "online">("cash");
  const [amount, setAmount] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [closeOpen, setCloseOpen] = useState(false);
  const [closeReason, setCloseReason] = useState("");
  const [rejectPay, setRejectPay] = useState<(typeof payments)[number] | null>(null);
  const [rejectPayReason, setRejectPayReason] = useState("");

  const total = num(bill.totalAmount), paid = num(bill.paidAmount), remaining = num(bill.remainingAmount);
  const closed = bill.status.toLowerCase() === "closed";
  const fullyPaid = remaining <= 0.001;
  const paymentsQ = useQuery({
    queryKey: ["staff", "payments", branchId, bill.id], refetchInterval: POLL_MS,
    queryFn: () => staffApi.payments(branchId, bill.id),
  });
  const payments = paymentsQ.data?.items ?? [];
  const pending = payments.filter((p) => p.status.toLowerCase() === "pendingreview");
  const pendingSum = pending.reduce((s, p) => s + num(p.claimedAmount ?? p.amount), 0);
  const methods = [...new Set(payments.filter((p) => p.status.toLowerCase() === "confirmed").map((p) => (p.method.toLowerCase().includes("cash") ? "cash" : "online")))];
  const mode = fullyPaid && methods.length > 1 ? "hybrid" : fullyPaid ? methods[0] : undefined;
  const state = fullyPaid ? "fully_paid" : paid > 0 ? "partial" : "unpaid";
  const jobsQ = useQuery({
    queryKey: ["staff", "print-jobs", branchId], refetchInterval: 15_000,
    queryFn: () => staffApi.printJobs(branchId),
  });
  const jobs = (jobsQ.data ?? []).filter((j) => j.sourceId === bill.id);
  const receiptQ = useQuery({
    queryKey: ["staff", "receipt", bill.id], enabled: receiptOpen, retry: false,
    queryFn: () => staffApi.billReceipt(bill.id),
  });

  const act = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    try { await fn(); invalidate(); toast.success(ok); }
    catch (e) { toast.error(e instanceof Error ? e.message : t("Something went wrong", "حدث خطأ")); }
    finally { setBusy(false); }
  };
  const record = () => {
    const n = Number(amount || remaining - pendingSum);
    if (!n || n <= 0) { setErr(t("Enter an amount greater than zero.", "أدخل مبلغًا أكبر من صفر.")); return; }
    if (n > remaining + 0.001) { setErr(t(`Amount exceeds the remaining ${money(remaining)}.`, `المبلغ يتجاوز المتبقي ${money(remaining)}.`)); return; }
    if (method === "online") {
      // Manual entry only (Samir decision 5): staff-side online recording has no
      // endpoint yet — guest payment-proofs are confirmed from the list above.
      setErr(t("Online payments are recorded by the guest's payment proof, then confirmed here.", "الدفع الأونلاين يسجله الضيف بإثبات الدفع ثم يُؤكد من هنا."));
      return;
    }
    void act(async () => { await staffApi.recordCash(bill.id, n); setAmount(""); setErr(""); },
      t(`Cash ${money(n)} received and confirmed`, `تم استلام وتأكيد ${money(n)} نقدًا`));
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between"><p className="font-bold">{t("Bill", "الفاتورة")}</p><div className="flex gap-1.5"><StatusBadge status={state} />{mode && <StatusBadge status={mode} />}</div></div>
      <dl className="grid grid-cols-3 gap-2 text-center">
        {[[t("Total", "الإجمالي"), total], [t("Paid", "المدفوع"), paid], [t("Remaining", "المتبقي"), remaining]].map(([l, v], i) => (
          <div key={i} className={cn("rounded-xl p-3", i === 2 && (v as number) > 0 ? "bg-warning-soft" : "bg-muted")}><dt className="text-[11px] text-muted-foreground">{l}</dt><dd className="num mt-0.5 font-bold">{money(v as number)}</dd></div>
        ))}
      </dl>
      {payments.length > 0 && (
        <ul className="space-y-2">
          {payments.map((p) => {
            const isCash = p.method.toLowerCase().includes("cash");
            const isPending = p.status.toLowerCase() === "pendingreview";
            return (
              <li key={p.id} className="row-in flex flex-wrap items-center gap-2 rounded-xl border p-3 text-sm">
                {isCash ? <Banknote className="size-4 text-secondary" /> : <CreditCard className="size-4 text-info" />}
                <span className="font-semibold">{isCash ? t("Cash", "نقدي") : t("Online", "أونلاين")}</span>
                <span className="num">{money(num(p.claimedAmount ?? p.amount))}</span>
                <span className="text-xs text-muted-foreground">{relative(p.createdAt)}{p.note ? ` · ${p.note}` : ""}</span>
                <span className="ms-auto"><StatusBadge status={isPending ? "pay_pending" : p.status.toLowerCase()} /></span>
                {isPending && (
                  <>
                    <Button size="sm" variant="success" className="w-full sm:w-auto" disabled={busy || remaining <= 0.001}
                      title={remaining <= 0.001 ? t("Bill already settled — reject this duplicate proof instead", "الفاتورة اتسددت خلاص — ارفض إثبات الدفع المكرر ده بدل التأكيد") : undefined}
                      onClick={() => void act(() => staffApi.confirmPayment(p.id, Math.min(num(p.claimedAmount ?? p.amount) || remaining, remaining)), t("Payment confirmed", "تم تأكيد الدفع"))}>
                      <CheckCircle2 />{t("Confirm received", "تأكيد الاستلام")}
                    </Button>
                    <Button size="sm" variant="ghost" className="text-destructive" disabled={busy}
                      onClick={() => { setRejectPay(p); setRejectPayReason(""); }}>
                      <XCircle />{t("Reject", "رفض")}
                    </Button>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {!closed && remaining > 0 && (
        <div className="rounded-xl bg-tint p-3">
          <p className="mb-2 text-xs font-semibold text-muted-foreground">{t("Record a payment", "تسجيل دفعة")}</p>
          <div className="flex flex-wrap gap-2">
            <div className="inline-flex rounded-lg border bg-card p-0.5">
              {([ "cash", "online" ] as const).map((m) => <button key={m} onClick={() => setMethod(m)} className={cn("press rounded-md px-3 py-1.5 text-xs font-semibold", method === m ? "bg-primary text-primary-foreground" : "")}>{m === "cash" ? t("Cash", "نقدي") : t("Online", "أونلاين")}</button>)}
            </div>
            <Input type="number" inputMode="decimal" min={0} placeholder={String(Math.max(0, remaining - pendingSum))} value={amount} onChange={(e) => { setAmount(e.target.value); setErr(""); }} className="h-9 w-28 flex-1" aria-label={t("Amount", "المبلغ")} />
            <Button size="sm" className="h-9" disabled={busy} onClick={record}>{t("Record", "تسجيل")}</Button>
          </div>
          {err && <p className="row-in mt-1.5 text-xs text-destructive">{err}</p>}
          <p className="mt-2 text-[11px] text-muted-foreground">{t("Use multiple methods to settle as Hybrid. Online amounts arrive as guest payment proofs to confirm.", "استخدم أكثر من طريقة للتسوية المختلطة. مبالغ الأونلاين تصل كإثبات دفع من الضيف للتأكيد.")}</p>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" disabled={!fullyPaid} onClick={() => setReceiptOpen(true)}><ReceiptText />{fullyPaid ? t("View receipt", "عرض الإيصال") : t("Receipt after full payment", "الإيصال بعد السداد الكامل")}</Button>
        {!closed && (
          <Button variant="ghost" size="sm" disabled={busy} onClick={() => setCloseOpen(true)}>
            <CheckCircle2 />{t("Close bill", "إغلاق الفاتورة")}
          </Button>
        )}
      </div>
      {jobs.length > 0 && (
        <ul className="space-y-1.5 text-xs">
          {jobs.slice(0, 4).map((j) => (
            <li key={j.id} className="flex items-center gap-2"><Printer className="size-3.5 text-muted-foreground" /><span className="flex-1">{j.documentType}</span><StatusBadge status={j.status.toLowerCase()} />{j.status.toLowerCase() === "failed" && <button disabled={busy} onClick={() => void act(() => staffApi.requeuePrintJob(branchId, j.id), t("Reprint queued", "تمت جدولة إعادة الطباعة"))} className="inline-flex items-center gap-1 font-semibold text-secondary"><RotateCcw className="size-3" />{t("Retry", "إعادة")}</button>}</li>
          ))}
        </ul>
      )}
      <Dialog open={closeOpen} onOpenChange={setCloseOpen}>
        <DialogContent className="rounded-2xl sm:max-w-md">
          <DialogHeader className="text-start"><DialogTitle>{t("Close this bill?", "إغلاق الفاتورة دي؟")}</DialogTitle>
          <DialogDescription>{remaining > 0.001 ? t(`There is still ${money(remaining)} unpaid. A reason is required.`, `لسه في ${money(remaining)} غير مدفوعة. السبب مطلوب.`) : t("The bill is fully paid. You can add a closing note if you want.", "الفاتورة مدفوعة بالكامل. تقدر تضيف ملاحظة إغلاق لو حابب.")}</DialogDescription></DialogHeader>
          <div><label className="mb-1.5 block text-sm font-semibold" htmlFor="staff-close-reason">{t("Closing reason", "سبب الإغلاق")}{remaining > 0.001 ? " *" : ""}</label>
          <Textarea id="staff-close-reason" value={closeReason} onChange={(e) => setCloseReason(e.target.value)} maxLength={256} placeholder={t("e.g. Guest left, settled outside the system…", "مثال: الضيف مشي، اتسددت خارج السيستم…")} /></div>
          <DialogFooter className="gap-2"><Button variant="outline" onClick={() => setCloseOpen(false)}>{t("Cancel", "إلغاء")}</Button>
          <Button variant="destructive" disabled={busy || (remaining > 0.001 && closeReason.trim().length < 3)}
            onClick={() => void act(async () => { await staffApi.closeBill(bill.id, closeReason.trim() || undefined); setCloseOpen(false); setCloseReason(""); }, t("Bill closed", "تم إغلاق الفاتورة"))}>{t("Close bill", "إغلاق الفاتورة")}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={!!rejectPay} onOpenChange={(o) => !o && setRejectPay(null)}>
        <DialogContent className="rounded-2xl sm:max-w-md">
          <DialogHeader className="text-start"><DialogTitle>{t("Reject this payment?", "رفض الدفعة دي؟")}</DialogTitle></DialogHeader>
          <div><label className="mb-1.5 block text-sm font-semibold" htmlFor="staff-reject-pay-reason">{t("Rejection reason", "سبب الرفض")} *</label>
          <Textarea id="staff-reject-pay-reason" value={rejectPayReason} onChange={(e) => setRejectPayReason(e.target.value)} maxLength={256} placeholder={t("e.g. Duplicate proof…", "مثال: إثبات مكرر…")} /></div>
          <DialogFooter className="gap-2"><Button variant="outline" onClick={() => setRejectPay(null)}>{t("Cancel", "إلغاء")}</Button>
          <Button variant="destructive" disabled={busy || rejectPayReason.trim().length < 3}
            onClick={() => rejectPay && void act(async () => { await staffApi.rejectPayment(rejectPay.id, rejectPayReason.trim()); setRejectPay(null); }, t("Payment rejected", "تم رفض الدفع"))}>{t("Reject payment", "رفض الدفعة")}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={receiptOpen} onOpenChange={setReceiptOpen}>
        <DialogContent className="max-h-[92vh] overflow-y-auto rounded-2xl sm:max-w-md">
          <DialogHeader className="text-start"><DialogTitle>{t("Digital receipt", "الإيصال الرقمي")}</DialogTitle></DialogHeader>
          {receiptQ.data ? <ReceiptView receipt={receiptQ.data} cafeName={cafeName} branchName={branchName} tableNumber={bill.tableNumber} />
            : <p className="py-6 text-center text-sm text-muted-foreground">{receiptQ.isError ? t("Receipt isn't available yet.", "الإيصال غير متاح بعد.") : t("Loading…", "جارٍ التحميل…")}</p>}
        </DialogContent>
      </Dialog>
    </div>
  );
}
