import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Banknote, BellRing, Check, ChefHat, ClipboardCheck, ConciergeBell, CreditCard, Loader2, PartyPopper, Plus, Receipt, ShieldAlert, Wifi, XCircle } from "lucide-react";
import { toast } from "sonner";
import { GuestFrame, GuestMessage } from "@/components/guest/GuestFrame";
import { ReceiptView } from "@/components/guest/ReceiptView";
import { StatusBadge } from "@/components/app/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useI18n } from "@/lib/i18n";
import { normalizeStatus } from "@/components/staff/api";
import {
  guestApi, parseGuestLink, useGuestContext, num, rememberOrder,
  loadRefundRef, saveRefundRef,
} from "@/components/guest/api";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/t/$tableId/order/$orderId")({ component: OrderStatus });

const STEPS = [
  { key: "pending", icon: ClipboardCheck, en: "Sent", ar: "أُرسل" },
  { key: "accepted", icon: Check, en: "Accepted", ar: "مقبول" },
  { key: "preparing", icon: ChefHat, en: "Preparing", ar: "قيد التحضير" },
  { key: "ready", icon: ConciergeBell, en: "Ready", ar: "جاهز" },
  { key: "served", icon: PartyPopper, en: "Served", ar: "تم التقديم" },
] as const;

function OrderStatus() {
  const { t, money, time } = useI18n();
  const { tableId, orderId } = Route.useParams();
  const { v } = Route.useSearch();
  const link = parseGuestLink(tableId, v)!;
  const ctx = useGuestContext(link).data!;
  const qc = useQueryClient();
  const [payOpen, setPayOpen] = useState(false);
  const [refundOpen, setRefundOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  // Manual payment entry (Samir decision 5): amount + note + optional proof image.
  const [proofAmount, setProofAmount] = useState("");
  const [proofNote, setProofNote] = useState("");
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [refundAmount, setRefundAmount] = useState("");
  const [refundReason, setRefundReason] = useState("");
  const [refundPaymentId, setRefundPaymentId] = useState("");

  const orderQ = useQuery({
    queryKey: ["guest", "order", link.slug, orderId], refetchInterval: 5000, retry: false,
    queryFn: () => guestApi.order(link.slug, orderId),
  });
  const o = orderQ.data;
  const billRef = o?.billReference ?? undefined;
  const paymentsQ = useQuery({
    queryKey: ["guest", "bill-payments", link.slug, billRef], enabled: !!billRef, refetchInterval: 10000, retry: false,
    queryFn: () => guestApi.billPayments(link.slug, billRef!),
  });
  const receiptQ = useQuery({
    queryKey: ["guest", "receipt", link.slug, billRef], enabled: !!billRef, refetchInterval: 15000, retry: false,
    queryFn: () => guestApi.receipt(link.slug, billRef!),
  });
  const optionsQ = useQuery({
    queryKey: ["guest", "payment-options", link.slug, link.code], enabled: payOpen, retry: false,
    queryFn: () => guestApi.paymentOptions(link),
  });
  const refundRef = billRef ? loadRefundRef(link.slug, billRef) : "";
  const refundQ = useQuery({
    queryKey: ["guest", "refund", link.slug, refundRef], enabled: !!refundRef, refetchInterval: 30000, retry: false,
    queryFn: () => guestApi.refundStatus(link.slug, refundRef),
  });

  useEffect(() => {
    if (o) rememberOrder(link, { publicReference: orderId, orderNumber: num(o.orderNumber), totalAmount: num(o.totalAmount), submittedAt: o.submittedAt, status: o.status });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [o?.status]);

  if (orderQ.isLoading) {
    return <GuestFrame cafeName={ctx.cafeName} tableNumber={num(ctx.tableNumber)}><GuestMessage icon={<Loader2 className="size-7 animate-spin" />} title={t("Loading your order…", "جارٍ تحميل طلبك…")} body={t("One moment.", "لحظة واحدة.")} /></GuestFrame>;
  }
  if (!o) {
    return <GuestFrame cafeName={ctx.cafeName} tableNumber={num(ctx.tableNumber)}><GuestMessage icon={<ShieldAlert className="size-7" />} title={t("Order not found", "الطلب غير موجود")} body={t("This order doesn't exist at this table.", "هذا الطلب غير موجود على هذه الطاولة.")} action={<Button asChild><Link to="/t/$tableId" params={{ tableId }} search={{ v }}>{t("Back to menu", "العودة للقائمة")}</Link></Button>} /></GuestFrame>;
  }

  const status = normalizeStatus(o.status);
  const idx = status === "rejected" || status === "cancelled" || status === "expired" ? -1 : STEPS.findIndex((x) => x.key === status);
  const receipt = receiptQ.data;
  const total = receipt ? num(receipt.totalAmount) : num(o.totalAmount);
  const paid = receipt ? num(receipt.paidAmount) : (paymentsQ.data ?? []).reduce((s, p) => s + num(p.amount), 0);
  const remaining = receipt ? num(receipt.remainingAmount) : Math.max(0, total - paid);
  const fullyPaid = remaining <= 0.001 && status !== "rejected" && status !== "expired";
  const wifiCodes = o.items.filter((i) => i.wifiCode);
  const gapToast = (what: string) => toast.info(t(`${what} isn't available in the backend yet — please ask a staff member.`, `${what} غير متاح في الباك إند بعد — من فضلك اطلب أحد الموظفين.`));

  const submitProof = async () => {
    if (!billRef) return;
    const amount = Number(proofAmount || remaining);
    if (!amount || amount <= 0) { toast.error(t("Enter an amount greater than zero.", "أدخل مبلغًا أكبر من صفر.")); return; }
    if (amount > remaining + 0.001) { toast.error(t(`Amount exceeds the remaining ${remaining}.`, `المبلغ أكبر من المتبقي ${remaining}.`)); return; }
    setBusy(true);
    try {
      const form = new FormData();
      form.set("ClaimedAmount", String(amount));
      if (proofNote.trim()) form.set("Note", proofNote.trim());
      if (proofFile) form.set("Image", proofFile);
      await guestApi.paymentProof(link.slug, billRef, form);
      setPayOpen(false);
      toast.success(t("Payment proof sent — the café will confirm it.", "تم إرسال إثبات الدفع — سيؤكده المقهى."));
      void qc.invalidateQueries({ queryKey: ["guest"] });
    } catch (e) { toast.error(e instanceof Error ? e.message : t("Something went wrong", "حدث خطأ")); }
    finally { setBusy(false); }
  };
  const submitRefund = async () => {
    if (!billRef) return;
    const paymentId = refundPaymentId || paymentsQ.data?.[0]?.paymentId;
    const amount = Number(refundAmount);
    if (!paymentId || !amount || amount <= 0 || !refundReason.trim()) {
      toast.error(t("Choose the payment, enter the amount and the reason.", "اختر الدفعة وأدخل المبلغ والسبب."));
      return;
    }
    setBusy(true);
    try {
      const form = new FormData();
      form.set("PaymentId", paymentId);
      form.set("ClaimedAmount", String(amount));
      form.set("Reason", refundReason.trim());
      const r = await guestApi.refundRequest(link.slug, billRef, form);
      saveRefundRef(link.slug, billRef, r.publicReference);
      setRefundOpen(false);
      toast.success(t("Refund request sent.", "تم إرسال طلب الاسترداد."));
      void qc.invalidateQueries({ queryKey: ["guest"] });
    } catch (e) { toast.error(e instanceof Error ? e.message : t("Something went wrong", "حدث خطأ")); }
    finally { setBusy(false); }
  };

  return (
    <GuestFrame cafeName={ctx.cafeName} tableNumber={num(o.tableNumber ?? ctx.tableNumber)}>
      <div className="page-enter space-y-5 px-4 pb-32 pt-4">
        <Link to="/t/$tableId" params={{ tableId }} search={{ v }} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground"><ArrowLeft className="size-4 flip-rtl" />{t("Menu", "القائمة")}</Link>
        <div className="flex items-center justify-between"><h1 className="text-2xl font-bold">{t("Order", "طلب")} <span className="num">#{num(o.orderNumber)}</span></h1><StatusBadge status={status} /></div>

        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => gapToast(t("Call waiter", "نداء الموظف"))}><BellRing />{t("Call waiter", "نادي الموظف")}</Button>
          <Button variant="outline" size="sm" onClick={() => gapToast(t("Request bill", "طلب الفاتورة"))}><Receipt />{t("Request bill", "اطلب الفاتورة")}</Button>
        </div>

        {status === "rejected" || status === "cancelled" || status === "expired" ? (
          <div className="row-in rounded-3xl bg-danger-soft p-5">
            <XCircle className="size-8 text-destructive" />
            <p className="mt-2 text-lg font-bold">{status === "expired" ? t("This order expired before the café accepted it", "انتهت مهلة هذا الطلب قبل قبول المقهى له") : t("Sorry, the café couldn't accept this order", "عذرًا، لم يتمكن المقهى من قبول هذا الطلب")}</p>
            {o.rejectionReason && <p className="mt-1 text-sm">{t("Reason", "السبب")}: {o.rejectionReason}</p>}
            <p className="mt-1 text-xs text-muted-foreground">{t("You won't be charged for it.", "لن يتم احتساب أي مبلغ.")}</p>
            <Button asChild className="mt-4"><Link to="/t/$tableId" params={{ tableId }} search={{ v }}>{t("Back to menu", "العودة للقائمة")}</Link></Button>
          </div>
        ) : (
          <section className="surface-card p-5" aria-live="polite">
            <p className="text-lg font-bold">
              {status === "pending" ? t("Waiting for the café to accept…", "في انتظار قبول المقهى…") : status === "accepted" ? t("Accepted! It's in the queue.", "تم القبول! الطلب في قائمة التحضير.") : status === "preparing" ? t("Your order is being prepared", "جارٍ تحضير طلبك") : status === "ready" ? t("Ready — it's on its way to you", "جاهز — في الطريق إليك") : t("Enjoy! Your order was served.", "بالهنا! تم تقديم طلبك.")}
            </p>
            <ol className="mt-5 flex items-start justify-between">
              {STEPS.map((st, i) => {
                const done = i <= idx;
                const Icon = st.icon;
                return (
                  <li key={st.key} className="relative flex flex-1 flex-col items-center text-center">
                    {i > 0 && <span className={cn("absolute end-1/2 top-5 h-0.5 w-full -translate-y-1/2 transition-colors duration-500 rtl:translate-x-0", done ? "bg-secondary" : "bg-border")} aria-hidden />}
                    <span className={cn("relative z-10 grid size-10 place-items-center rounded-full border-2 transition-all duration-500", done ? "border-secondary bg-secondary text-secondary-foreground" : "border-border bg-card text-muted-foreground", i === idx && status !== "served" && "status-pulse")}><Icon className="size-4" /></span>
                    <span className={cn("mt-1.5 text-[11px]", done ? "font-semibold" : "text-muted-foreground")}>{t(st.en, st.ar)}</span>
                  </li>
                );
              })}
            </ol>
            <p className="mt-4 text-xs text-muted-foreground">{t("Sent at", "أُرسل في")} {time(o.submittedAt)} · {t("Submitted orders can't be edited. Need a change? Ask a staff member.", "لا يمكن تعديل الطلب بعد الإرسال. تحتاج تغييرًا؟ اطلب أحد الموظفين.")}</p>
          </section>
        )}

        <section className="surface-card p-5">
          <p className="mb-3 font-bold">{t("Items", "الأصناف")}</p>
          <ul className="space-y-2 text-sm">
            {o.items.map((i, ix) => (
              <li key={ix} className="flex justify-between gap-3">
                <span>{num(i.quantity)}× {i.productName}{i.sizeName && <span className="text-muted-foreground"> · {i.sizeName}</span>}{i.addonNames.length > 0 && <span className="text-muted-foreground"> · {i.addonNames.join(", ")}</span>}</span>
                {i.wifiCode ? <span className="flex items-center gap-1 font-mono font-bold" dir="ltr"><Wifi className="size-3.5" />{i.wifiCode}</span>
                  : i.wifiCodePending ? <span className="text-xs text-muted-foreground">{t("WiFi code after payment", "كود الواي فاي بعد الدفع")}</span> : null}
              </li>
            ))}
          </ul>
          {status !== "rejected" && status !== "expired" && (
            <div className="mt-4 space-y-1 border-t pt-3 text-sm">
              <div className="flex justify-between font-bold"><span>{t("Total", "الإجمالي")}</span><span className="num">{money(total)}</span></div>
              {paid > 0 && <div className="flex justify-between text-success"><span>{t("Paid", "المدفوع")}</span><span className="num">{money(paid)}</span></div>}
              {!fullyPaid && <div className="flex justify-between"><span>{t("Remaining", "المتبقي")}</span><span className="num font-bold">{money(remaining)}</span></div>}
            </div>
          )}
        </section>

        {status !== "rejected" && status !== "expired" && !fullyPaid && (
          <section className="surface-card p-5">
            <p className="font-bold">{t("Payment", "الدفع")}</p>
            {status === "pending" ? <p className="mt-1 text-sm text-muted-foreground">{t("You can pay once the café accepts your order.", "يمكنك الدفع بعد قبول المقهى لطلبك.")}</p> : (
              <>
                <p className="mt-1 text-sm text-muted-foreground">{t("Pay whenever you're ready — cash or online.", "ادفع وقتما تريد — نقدًا أو أونلاين.")}</p>
                <Button size="lg" className="mt-3 w-full" disabled={!billRef} onClick={() => setPayOpen(true)}>{t(`Pay ${money(remaining)}`, `ادفع ${money(remaining)}`)}</Button>
              </>
            )}
          </section>
        )}

        {fullyPaid && receipt && (
          <section className="row-in space-y-4">
            <div className="flex items-center gap-3 rounded-2xl bg-success-soft p-4"><PartyPopper className="icon-pop size-6 text-success" /><div><p className="font-bold">{t("Bill fully paid — thank you!", "تم سداد الفاتورة بالكامل — شكرًا لك!")}</p><p className="text-xs text-muted-foreground">{t("Your digital receipt is below.", "إيصالك الرقمي بالأسفل.")}</p></div></div>
            {wifiCodes.length > 0 && <p className="text-center text-sm font-semibold"><Wifi className="me-1 inline size-4" />{t("Your WiFi token is on the receipt.", "كود الواي فاي على الإيصال.")}</p>}
            <ReceiptView receipt={receipt} cafeName={ctx.cafeName} branchName={ctx.branchName} tableNumber={o.tableNumber ?? ctx.tableNumber} orderNumber={num(o.orderNumber)} />
          </section>
        )}

        {(paymentsQ.data ?? []).length > 0 && (
          <section className="surface-card p-5">
            <p className="font-bold">{t("Refund", "الاسترداد")}</p>
            {refundQ.data ? (
              <p className="mt-1 text-sm text-muted-foreground">{t("Your refund request", "طلب الاسترداد")} <span dir="ltr" className="font-mono">{refundQ.data.publicReference}</span> · <StatusBadge status={refundQ.data.status.toLowerCase()} label={refundQ.data.status} />{refundQ.data.resolutionNote ? ` · ${refundQ.data.resolutionNote}` : ""}</p>
            ) : (
              <>
                <p className="mt-1 text-sm text-muted-foreground">{t("Something wrong with a payment? Ask the café for a refund.", "في مشكلة في دفعة؟ اطلب استرداد من المقهى.")}</p>
                <Button variant="outline" className="mt-3" onClick={() => setRefundOpen(true)}>{t("Request a refund", "طلب استرداد")}</Button>
              </>
            )}
          </section>
        )}
      </div>

      {status !== "pending" && (
        <div className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-xl p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <Button asChild size="xl" variant="coffee" className="w-full shadow-pop"><Link to="/t/$tableId" params={{ tableId }} search={{ v }}><Plus />{t("Order more", "اطلب المزيد")}</Link></Button>
        </div>
      )}

      <Sheet open={payOpen} onOpenChange={setPayOpen}>
        <SheetContent side="bottom" className="mx-auto max-w-xl rounded-t-3xl px-5 pb-8 pt-6">
          <SheetHeader className="px-0 text-start"><SheetTitle>{t("How would you like to pay?", "كيف تحب أن تدفع؟")}</SheetTitle><SheetDescription className="num">{money(remaining)}</SheetDescription></SheetHeader>
          <div className="mt-4 space-y-3">
            <button onClick={() => gapToast(t("Cash payment request", "طلب الدفع نقدًا"))} className="press surface-card flex w-full items-center gap-4 p-4 text-start"><span className="grid size-12 place-items-center rounded-xl bg-chip text-primary"><Banknote className="size-6" /></span><div className="flex-1"><p className="font-bold">{t("Cash", "نقدًا")}</p><p className="text-xs text-muted-foreground">{t("A staff member will collect it at your table.", "سيستلمها أحد الموظفين على طاولتك.")}</p></div></button>
            <div className="surface-card p-4">
              <div className="flex items-center gap-4"><span className="grid size-12 place-items-center rounded-xl bg-info-soft text-info"><CreditCard className="size-6" /></span><div className="flex-1"><p className="font-bold">{optionsQ.data?.methodLabel || t("Pay online", "ادفع أونلاين")}</p><p className="text-xs text-muted-foreground">{t("Transfer, then send the payment proof for confirmation.", "حوّل ثم أرسل إثبات الدفع للتأكيد.")}</p></div></div>
              {optionsQ.data?.onlineEnabled && (optionsQ.data.paymentAddress || optionsQ.data.paymentLink) && (
                <div className="mt-3 space-y-1 rounded-xl bg-muted p-3 text-sm">
                  {optionsQ.data.displayName && <p>{optionsQ.data.displayName}</p>}
                  {optionsQ.data.paymentAddress && <p dir="ltr" className="font-mono font-bold">{optionsQ.data.paymentAddress}</p>}
                  {optionsQ.data.paymentLink && <a href={optionsQ.data.paymentLink} target="_blank" rel="noopener noreferrer" className="block break-all text-secondary underline" dir="ltr">{optionsQ.data.paymentLink}</a>}
                </div>
              )}
              <div className="mt-3 space-y-2">
                <Input type="number" inputMode="decimal" min={0} placeholder={String(remaining)} value={proofAmount} onChange={(e) => setProofAmount(e.target.value)} aria-label={t("Amount paid", "المبلغ المدفوع")} />
                <Input value={proofNote} onChange={(e) => setProofNote(e.target.value)} placeholder={t("Note (optional)", "ملاحظة (اختياري)")} aria-label={t("Note", "ملاحظة")} />
                <Input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setProofFile(e.target.files?.[0] ?? null)} aria-label={t("Payment proof image", "صورة إثبات الدفع")} />
              </div>
              <Button size="lg" className="mt-3 w-full" disabled={busy} onClick={() => void submitProof()}>{busy ? t("Sending…", "جارٍ الإرسال…") : t("Send payment proof", "إرسال إثبات الدفع")}</Button>
            </div>
          </div>
        </SheetContent>
      </Sheet>

      <Sheet open={refundOpen} onOpenChange={setRefundOpen}>
        <SheetContent side="bottom" className="mx-auto max-w-xl rounded-t-3xl px-5 pb-8 pt-6">
          <SheetHeader className="px-0 text-start"><SheetTitle>{t("Request a refund", "طلب استرداد")}</SheetTitle></SheetHeader>
          <div className="mt-4 space-y-3">
            <div className="flex flex-wrap gap-2">
              {(paymentsQ.data ?? []).map((p) => (
                <button key={p.paymentId} onClick={() => { setRefundPaymentId(p.paymentId); setRefundAmount(String(num(p.amount))); }} aria-pressed={(refundPaymentId || paymentsQ.data?.[0]?.paymentId) === p.paymentId}
                  className={cn("press rounded-full border px-3 py-1.5 text-xs", (refundPaymentId || paymentsQ.data?.[0]?.paymentId) === p.paymentId && "border-secondary bg-chip font-semibold")}>
                  {p.method} · <span className="num">{money(num(p.amount))}</span>
                </button>
              ))}
            </div>
            <Input type="number" inputMode="decimal" min={0} value={refundAmount} onChange={(e) => setRefundAmount(e.target.value)} placeholder={t("Amount", "المبلغ")} aria-label={t("Refund amount", "مبلغ الاسترداد")} />
            <Textarea value={refundReason} onChange={(e) => setRefundReason(e.target.value)} placeholder={t("Why are you requesting a refund?", "ليه بتطلب استرداد؟")} aria-label={t("Reason", "السبب")} />
            <Button size="lg" className="w-full" disabled={busy} onClick={() => void submitRefund()}>{busy ? t("Sending…", "جارٍ الإرسال…") : t("Send refund request", "إرسال طلب الاسترداد")}</Button>
          </div>
        </SheetContent>
      </Sheet>
    </GuestFrame>
  );
}
