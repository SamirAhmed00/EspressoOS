import { useState } from "react";
import { Check, X } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { StatusBadge } from "@/components/app/StatusBadge";
import { useI18n } from "@/lib/i18n";
import {
  isPendingOrder,
  n,
  statusKey,
  statusLabel,
  tget,
  tpost,
  useTMutation,
  useTQuery,
  type OrderItem,
} from "@/components/owner/api";
import { BillPanel } from "./BillPanel";

const REJECTION_REASONS: [string, string][] = [
  ["Kitchen is closed", "المطبخ مغلق"],
  ["Item unavailable", "الصنف غير متاح"],
  ["Too busy right now", "ازدحام شديد حاليًا"],
];

/** Order detail sheet. Backend exposes accept/reject only (no serve/cancel/status PUT). */
export function OrderDetailSheet({
  orderId,
  branchId,
  onOpenChange,
  canOperate = true,
}: {
  orderId: string | null;
  branchId?: string;
  onOpenChange: (o: boolean) => void;
  canOperate?: boolean;
}) {
  const { t, money, time, dir } = useI18n();
  const q = useTQuery<OrderItem>(["owner", "order", orderId], tget(`/orders/${orderId}`), {
    enabled: !!orderId,
    refetchInterval: 10_000,
  });
  const o = q.data;
  const [rejectOpen, setRejectOpen] = useState(false);
  const [reason, setReason] = useState(REJECTION_REASONS[0]![0]);
  const [other, setOther] = useState("");
  const { dir: langDir } = useI18n();
  const invalidate = [
    ["owner", "orders"],
    ["owner", "order", orderId],
  ];
  const accept = useTMutation(() => tpost(`/orders/${orderId}/accept`), {
    invalidate,
    success: o
      ? t(`Order #${n(o.orderNumber)} accepted`, `تم قبول الطلب #${n(o.orderNumber)}`)
      : undefined,
  });
  const reject = useTMutation((r: string) => tpost(`/orders/${orderId}/reject`, { reason: r }), {
    invalidate,
    success: t("Order rejected", "تم رفض الطلب"),
  });
  return (
    <Sheet open={!!orderId} onOpenChange={onOpenChange}>
      <SheetContent
        side={dir === "rtl" ? "left" : "right"}
        className="flex w-full flex-col gap-0 overflow-y-auto p-0 sm:max-w-lg"
      >
        {q.isLoading && (
          <div className="space-y-4 p-6" aria-busy="true">
            <div className="skeleton-shimmer h-24 rounded-2xl" />
            <div className="skeleton-shimmer h-64 rounded-2xl" />
          </div>
        )}
        {q.error && (
          <p className="p-6 text-sm text-destructive" role="alert">
            {q.error.message}
          </p>
        )}
        {o && (
          <>
            <SheetHeader className="border-b bg-tint px-6 py-5 text-start">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={statusKey(o.status)} label={statusLabel(o.status, t)} />
                <StatusBadge status={statusKey(o.serviceType)} label={o.serviceType} />
              </div>
              <SheetTitle className="text-xl">
                {t("Order", "طلب")} #{n(o.orderNumber)}
              </SheetTitle>
              <SheetDescription>
                {o.tableNumber != null && (
                  <>
                    {t("Table", "طاولة")} {n(o.tableNumber)} ·{" "}
                  </>
                )}
                {time(o.submittedAt)}
                {o.guestDisplayName && (
                  <>
                    {" "}
                    · {t("for", "لـ")} <b>{o.guestDisplayName}</b>
                  </>
                )}
              </SheetDescription>
            </SheetHeader>
            <div className="space-y-6 px-6 py-5">
              {canOperate && isPendingOrder(o.status) && (
                <div className="flex gap-2">
                  <Button
                    variant="success"
                    className="flex-1"
                    disabled={accept.isPending}
                    onClick={() => accept.mutate(undefined)}
                  >
                    <Check />
                    {t("Accept", "قبول")}
                  </Button>
                  <Button
                    variant="outline"
                    className="flex-1 text-destructive hover:bg-danger-soft hover:text-destructive"
                    onClick={() => setRejectOpen(true)}
                  >
                    <X />
                    {t("Reject", "رفض")}
                  </Button>
                </div>
              )}
              {statusKey(o.status) === "rejected" && (
                <p className="rounded-xl bg-danger-soft p-3 text-sm text-destructive">
                  {t("Rejected", "مرفوض")}
                </p>
              )}
              <div>
                <p className="mb-2 font-bold">{t("Items", "الأصناف")}</p>
                <ul className="divide-y rounded-xl border">
                  {o.items.map((i, k) => (
                    <li key={k} className="flex items-start gap-3 p-3 text-sm">
                      <span className="num grid size-7 shrink-0 place-items-center rounded-lg bg-chip text-xs font-bold text-primary">
                        {n(i.quantity)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold">{i.productName}</p>
                        {(i.sizeName || i.addonNames.length > 0) && (
                          <p className="text-xs text-muted-foreground">
                            {[i.sizeName, ...i.addonNames].filter(Boolean).join(" · ")}
                          </p>
                        )}
                        {i.stationName && (
                          <p className="mt-1 text-[11px] text-muted-foreground">{i.stationName}</p>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 flex justify-between text-sm font-bold">
                  <span>{t("Total", "الإجمالي")}</span>
                  <span className="num">{money(n(o.totalAmount))}</span>
                </p>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  {t(
                    "Prices are snapshots taken when the order was submitted.",
                    "الأسعار مثبتة لحظة إرسال الطلب.",
                  )}
                </p>
              </div>
              <BillPanel orderId={o.id} branchId={branchId} canRecord={canOperate} />
              <div>
                <p className="mb-2 font-bold">{t("Timeline", "المسار الزمني")}</p>
                <ol className="space-y-2 border-s-2 border-border ps-4">
                  <li className="relative text-sm">
                    <span className="absolute -start-[23px] top-1.5 size-3 rounded-full border-2 border-card bg-secondary" />
                    <span className="font-semibold">{t("Submitted", "أُرسل")}</span>{" "}
                    <span className="text-xs text-muted-foreground">{time(o.submittedAt)}</span>
                  </li>
                  {o.updatedAt !== o.submittedAt && (
                    <li className="relative text-sm">
                      <span className="absolute -start-[23px] top-1.5 size-3 rounded-full border-2 border-card bg-secondary" />
                      <StatusBadge status={statusKey(o.status)} label={statusLabel(o.status, t)} />{" "}
                      <span className="text-xs text-muted-foreground">{time(o.updatedAt)}</span>
                    </li>
                  )}
                </ol>
              </div>
            </div>
            <Dialog open={rejectOpen} onOpenChange={setRejectOpen}>
              <DialogContent className="rounded-2xl">
                <DialogHeader className="text-start">
                  <DialogTitle>
                    {t(`Reject order #${n(o.orderNumber)}?`, `رفض الطلب #${n(o.orderNumber)}؟`)}
                  </DialogTitle>
                </DialogHeader>
                <RadioGroup value={reason} onValueChange={(v) => { setReason(v); if (v !== "__other") setOther(t(v, REJECTION_REASONS.find((x) => x[0] === v)?.[1] ?? v)); }} className="gap-2">
                  {[...REJECTION_REASONS.map((r) => r[0]), "__other"].map((r) => (
                    <label
                      key={r}
                      className="flex items-center gap-3 rounded-xl border p-3 text-sm"
                    >
                      <RadioGroupItem value={r} />
                      {r === "__other"
                        ? t("Other", "أخرى")
                        : t(r, REJECTION_REASONS.find((x) => x[0] === r)![1])}
                    </label>
                  ))}
                </RadioGroup>
                <div>
                  <label className="mb-1.5 block text-sm font-semibold" htmlFor="reject-reason">
                    {t("Rejection reason", "سبب الرفض")} *
                  </label>
                  <Textarea
                    id="reject-reason"
                    value={other}
                    onChange={(e) => setOther(e.target.value)}
                    placeholder={t("Reason shown to the guest", "السبب الذي يظهر للضيف")}
                    maxLength={256}
                  />
                  <p className="mt-1 text-[11px] text-muted-foreground">{t("Required, at least 3 characters. The guest sees this reason.", "مطلوب، 3 حروف على الأقل. الضيف هيشوف السبب ده.")}</p>
                </div>
                <DialogFooter className="gap-2">
                  <Button variant="outline" onClick={() => setRejectOpen(false)}>
                    {t("Cancel", "إلغاء")}
                  </Button>
                  <Button
                    variant="destructive"
                    disabled={reject.isPending || other.trim().length < 3}
                    onClick={() => {
                      const r = other.trim();
                      if (r.length < 3) return;
                      reject.mutate(r, { onSuccess: () => setRejectOpen(false) });
                    }}
                  >
                    {t("Reject order", "رفض الطلب")}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
