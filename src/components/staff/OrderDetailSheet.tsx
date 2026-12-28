import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, ConciergeBell, X } from "lucide-react";
import { toast } from "sonner";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { StatusBadge } from "@/components/app/StatusBadge";
import { useI18n } from "@/lib/i18n";
import { StaffBillPanel } from "./BillPanel";
import { staffApi, normalizeStatus, num, REJECTION_REASONS, useInvalidateStaff, type OrderFeedItem, type BillDetail } from "./api";

/** The order feed has no billId; resolve the bill whose groups contain the order. */
export function useBillForOrder(branchId: string | undefined, orderId: string | undefined, tableNumber?: number | null) {
  return useQuery({
    queryKey: ["staff", "bill-for-order", branchId, orderId], enabled: !!branchId && !!orderId, retry: false,
    queryFn: async (): Promise<BillDetail | null> => {
      const [open, closed] = await Promise.all([staffApi.bills(branchId!, "Open"), staffApi.bills(branchId!, "Closed")]);
      const candidates = [...open.items, ...closed.items].slice(0, 60);
      const details = await Promise.all(candidates.map((b) => staffApi.bill(b.id).catch(() => null)));
      const ix = details.findIndex((d) => d?.groups.some((g) => g.orders.some((o) => o.id === orderId)));
      if (ix < 0) return null;
      // BillDetail has no tableNumber live; merge from list item / order.
      const found = details[ix]!;
      return { ...found, tableNumber: found.tableNumber ?? candidates[ix]?.tableNumber ?? tableNumber ?? null };
    },
  });
}

/** Same sheet as components/orders/OrderDetail, wired to accept/reject + bills.
 *  Served/preparing/ready transitions have no backend endpoint yet (gap). */
export function StaffOrderDetailSheet({ order, branchId, cafeName, branchName, onOpenChange }: {
  order: OrderFeedItem | null; branchId: string; cafeName?: string; branchName?: string;
  onOpenChange: (o: boolean) => void;
}) {
  const { t, L, money, time, dir } = useI18n();
  const invalidate = useInvalidateStaff();
  const [rejectOpen, setRejectOpen] = useState(false);
  const [reason, setReason] = useState<string>(REJECTION_REASONS[0].en);
  const [other, setOther] = useState("");
  const [busy, setBusy] = useState(false);
  const billQ = useBillForOrder(branchId, order?.id, order?.tableNumber);
  const o = order;
  const status = o ? normalizeStatus(o.status) : "";
  const act = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    try { await fn(); invalidate(); toast.success(ok); }
    catch (e) { toast.error(e instanceof Error ? e.message : t("Something went wrong", "حدث خطأ")); }
    finally { setBusy(false); }
  };
  return (
    <Sheet open={!!o} onOpenChange={onOpenChange}>
      <SheetContent side={dir === "rtl" ? "left" : "right"} className="flex w-full flex-col gap-0 overflow-y-auto p-0 sm:max-w-lg">
        {o && (
          <>
            <SheetHeader className="border-b bg-tint px-6 py-5 text-start">
              <div className="flex flex-wrap items-center gap-2"><StatusBadge status={status} /><StatusBadge status={o.serviceType?.toLowerCase() || "qr"} /></div>
              <SheetTitle className="text-xl">{t("Order", "طلب")} #{num(o.orderNumber)}</SheetTitle>
              <SheetDescription>
                {t("Table", "طاولة")} <span className="num">{o.tableNumber ?? "—"}</span>{branchName ? <> · {branchName}</> : null} · {time(o.submittedAt)}
                {o.guestDisplayName && <> · {t("for", "لـ")} <b>{o.guestDisplayName}</b></>}
              </SheetDescription>
            </SheetHeader>
            <div className="space-y-6 px-6 py-5">
              {status === "pending" && (
                <div className="flex gap-2">
                  <Button variant="success" className="flex-1" disabled={busy} onClick={() => void act(() => staffApi.accept(o.id), t(`Order #${num(o.orderNumber)} accepted`, `تم قبول الطلب #${num(o.orderNumber)}`))}><Check />{t("Accept", "قبول")}</Button>
                  <Button variant="outline" className="flex-1 text-destructive hover:bg-danger-soft hover:text-destructive" disabled={busy} onClick={() => setRejectOpen(true)}><X />{t("Reject", "رفض")}</Button>
                </div>
              )}
              {status === "ready" && (
                <Button className="w-full" disabled title={t("Served transition isn't in the backend yet", "حالة التقديم غير متاحة في الباك إند بعد")}>
                  <ConciergeBell />{t("Mark handed over / served", "تأكيد التسليم للعميل")}
                </Button>
              )}
              <div>
                <p className="mb-2 font-bold">{t("Items", "الأصناف")}</p>
                <ul className="divide-y rounded-xl border">
                  {o.items.map((i, ix) => (
                    <li key={ix} className="flex items-start gap-3 p-3 text-sm">
                      <span className="num grid size-7 shrink-0 place-items-center rounded-lg bg-chip text-xs font-bold text-primary">{num(i.quantity)}</span>
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold">{i.productName}</p>
                        {(i.sizeName || i.addonNames.length > 0) && <p className="text-xs text-muted-foreground">{[i.sizeName, ...i.addonNames].filter(Boolean).join(" · ")}</p>}
                        {i.stationName && <p className="mt-1 text-[11px] text-muted-foreground">{i.stationName}</p>}
                      </div>
                    </li>
                  ))}
                </ul>
                <div className="mt-2 flex justify-between text-sm font-bold"><span>{t("Total", "الإجمالي")}</span><span className="num">{money(num(o.totalAmount))}</span></div>
                <p className="mt-2 text-[11px] text-muted-foreground">{t("Prices are snapshots taken when the order was submitted.", "الأسعار مثبتة لحظة إرسال الطلب.")}</p>
              </div>
              {billQ.data ? <StaffBillPanel bill={billQ.data} branchId={branchId} cafeName={cafeName} branchName={branchName} />
                : <p className="text-sm text-muted-foreground">{billQ.isLoading ? t("Loading bill…", "جارٍ تحميل الفاتورة…") : t("No bill found for this order yet.", "لا توجد فاتورة لهذا الطلب بعد.")}</p>}
              <div>
                <p className="mb-2 font-bold">{t("Timeline", "المسار الزمني")}</p>
                <ol className="space-y-2 border-s-2 border-border ps-4">
                  <li className="relative text-sm"><span className="absolute -start-[23px] top-1.5 size-3 rounded-full border-2 border-card bg-secondary" /><span className="font-semibold">{t("Submitted", "أُرسل")}</span> <span className="text-xs text-muted-foreground">{time(o.submittedAt)}</span></li>
                  {o.updatedAt !== o.submittedAt && (
                    <li className="relative text-sm"><span className="absolute -start-[23px] top-1.5 size-3 rounded-full border-2 border-card bg-secondary" /><StatusBadge status={status} /> <span className="text-xs text-muted-foreground">{time(o.updatedAt)}</span></li>
                  )}
                </ol>
              </div>
            </div>
            <Dialog open={rejectOpen} onOpenChange={setRejectOpen}>
              <DialogContent className="rounded-2xl">
                <DialogHeader className="text-start"><DialogTitle>{t(`Reject order #${num(o.orderNumber)}?`, `رفض الطلب #${num(o.orderNumber)}؟`)}</DialogTitle></DialogHeader>
                <RadioGroup value={reason} onValueChange={setReason} className="gap-2">
                  {[...REJECTION_REASONS.map((r) => r.en), "__other"].map((r) => <label key={r} className="flex items-center gap-3 rounded-xl border p-3 text-sm"><RadioGroupItem value={r} />{r === "__other" ? t("Other", "أخرى") : L(REJECTION_REASONS.find((x) => x.en === r))}</label>)}
                </RadioGroup>
                {reason === "__other" && <Textarea value={other} onChange={(e) => setOther(e.target.value)} placeholder={t("Reason shown to the guest", "السبب الذي يظهر للضيف")} />}
                <DialogFooter className="gap-2"><Button variant="outline" onClick={() => setRejectOpen(false)}>{t("Cancel", "إلغاء")}</Button><Button variant="destructive" disabled={busy} onClick={() => { const r = reason === "__other" ? other.trim() : reason; if (!r) return; setRejectOpen(false); void act(() => staffApi.reject(o.id, r), t("Order rejected", "تم رفض الطلب")); }}>{t("Reject order", "رفض الطلب")}</Button></DialogFooter>
              </DialogContent>
            </Dialog>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
