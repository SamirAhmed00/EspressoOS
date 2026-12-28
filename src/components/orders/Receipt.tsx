import { Wifi } from "lucide-react";
import { CupMark } from "@/components/brand/Logo";
import { useI18n } from "@/lib/i18n";
import { StatusBadge } from "@/components/app/StatusBadge";
import { n, tget, useTQuery, type ReceiptDetail } from "@/components/owner/api";

/** Digital receipt from GET /bills/{billId}/receipt (or /receipts/{receiptId}). */
export function ReceiptView({ billId, receiptId }: { billId?: string; receiptId?: string }) {
  const { t, money, dateTime } = useI18n();
  const q = useTQuery<ReceiptDetail>(
    ["owner", "receipt", billId ?? receiptId],
    tget(receiptId ? `/receipts/${receiptId}` : `/bills/${billId}/receipt`),
    { enabled: !!(billId || receiptId) },
  );
  if (q.isLoading)
    return (
      <div className="skeleton-shimmer mx-auto h-64 w-full max-w-sm rounded-2xl" aria-busy="true" />
    );
  if (q.error || !q.data)
    return (
      <p className="text-center text-sm text-muted-foreground">
        {q.error?.message ?? t("No receipt yet", "لا يوجد إيصال بعد")}
      </p>
    );
  const r = q.data;
  const wifiCodes = r.groups.flatMap((g) =>
    g.lines.filter((l) => l.wifiCode).map((l) => l.wifiCode as string),
  );
  return (
    <div className="mx-auto w-full max-w-sm rounded-2xl border border-dashed border-border bg-card p-5 font-mono text-[13px] text-ink shadow-card">
      <div className="text-center">
        <CupMark className="mx-auto size-8 text-secondary" />
        <p className="mt-1 font-sans text-base font-bold">{t("Receipt", "إيصال")}</p>
      </div>
      <div className="my-3 border-t border-dashed" />
      <div className="flex justify-between">
        <span>{t("Receipt", "إيصال")}</span>
        <span dir="ltr">{r.receiptNumber}</span>
      </div>
      <div className="flex justify-between">
        <span>{t("Date", "التاريخ")}</span>
        <span>{dateTime(r.issuedAt)}</span>
      </div>
      <div className="my-3 border-t border-dashed" />
      {r.groups.map((g, gi) => (
        <div key={gi} className="mb-2">
          {g.guestDisplayName && (
            <p className="font-sans text-xs font-semibold text-muted-foreground">
              {g.guestDisplayName}
            </p>
          )}
          {g.lines.map((l, li) => (
            <div key={li} className="mb-1.5">
              <div className="flex justify-between gap-2">
                <span>
                  {n(l.quantity)}× {l.productName}
                </span>
                <span className="num">{money(n(l.lineTotal))}</span>
              </div>
              {(l.sizeName || l.addons) && (
                <p className="ps-4 text-[11px] text-muted-foreground">
                  {[l.sizeName, l.addons].filter(Boolean).join(" · ")}
                </p>
              )}
            </div>
          ))}
        </div>
      ))}
      <div className="my-3 border-t border-dashed" />
      <div className="flex justify-between font-bold">
        <span>{t("Total", "الإجمالي")}</span>
        <span className="num">{money(n(r.totalAmount))}</span>
      </div>
      {r.payments.map((p, i) => (
        <div key={i} className="flex justify-between text-muted-foreground">
          <span>{p.method}</span>
          <span className="num">{money(n(p.amount))}</span>
        </div>
      ))}
      <div className="mt-1 flex justify-between">
        <span>{t("Paid", "المدفوع")}</span>
        <span className="num">{money(n(r.paidAmount))}</span>
      </div>
      <div className="flex justify-between">
        <span>{t("Remaining", "المتبقي")}</span>
        <span className="num">{money(n(r.remainingAmount))}</span>
      </div>
      {n(r.remainingAmount) <= 0 && (
        <div className="mt-1 flex justify-between">
          <span>{t("Settlement", "التسوية")}</span>
          <StatusBadge status="fully_paid" />
        </div>
      )}
      {wifiCodes.map((code) => (
        <div key={code} className="mt-3 rounded-xl bg-tint p-3 text-center font-sans">
          <p className="flex items-center justify-center gap-1.5 text-xs font-semibold text-muted-foreground">
            <Wifi className="size-3.5" />
            {t("WiFi access", "دخول الواي فاي")}
          </p>
          <p className="mt-1 font-mono text-xl font-bold tracking-[0.25em] text-primary" dir="ltr">
            {code}
          </p>
        </div>
      ))}
    </div>
  );
}
