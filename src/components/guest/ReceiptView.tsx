import { Wifi } from "lucide-react";
import { CupMark } from "@/components/brand/Logo";
import { useI18n } from "@/lib/i18n";
import { StatusBadge } from "@/components/app/StatusBadge";
import type { ReceiptDetail } from "@/components/staff/api";
import { num } from "./api";

/** Digital receipt (GET bills/{id}/receipt or guest/receipts/{billReference}).
 *  Same card as the former demo ReceiptView, fed by ReceiptDetail. */
export function ReceiptView({ receipt, cafeName, branchName, tableNumber, orderNumber }: {
  receipt: ReceiptDetail; cafeName?: string; branchName?: string; tableNumber?: number | null; orderNumber?: number;
}) {
  const { t, money, dateTime } = useI18n();
  const wifiLines = receipt.groups.flatMap((g) => g.lines.filter((l) => l.wifiCode));
  const methods = [...new Set(receipt.payments.map((p) => p.method.toLowerCase()))];
  const mode = num(receipt.remainingAmount) > 0 ? null : methods.length > 1 ? "hybrid" : methods[0]?.includes("cash") ? "cash" : methods.length ? "online" : null;
  return (
    <div className="mx-auto w-full max-w-sm rounded-2xl border border-dashed border-border bg-card p-5 font-mono text-[13px] text-ink shadow-card">
      <div className="text-center">
        <CupMark className="mx-auto size-8 text-secondary" />
        {cafeName && <p className="mt-1 font-sans text-base font-bold">{cafeName}</p>}
        {branchName && <p className="font-sans text-xs text-muted-foreground">{branchName}</p>}
      </div>
      <div className="my-3 border-t border-dashed" />
      <div className="flex justify-between"><span>{t("Receipt", "إيصال")}</span><span dir="ltr">{receipt.receiptNumber}</span></div>
      {orderNumber != null && <div className="flex justify-between"><span>{t("Order", "طلب")}</span><span dir="ltr">#{orderNumber}</span></div>}
      {tableNumber != null && <div className="flex justify-between"><span>{t("Table", "طاولة")}</span><span className="num">{tableNumber}</span></div>}
      <div className="flex justify-between"><span>{t("Date", "التاريخ")}</span><span>{dateTime(receipt.issuedAt)}</span></div>
      <div className="my-3 border-t border-dashed" />
      {receipt.groups.map((g, gi) => (
        <div key={gi}>
          {receipt.groups.length > 1 && <p className="mb-1 font-sans font-bold">{g.guestDisplayName}</p>}
          {g.lines.map((l, li) => (
            <div key={li} className="mb-1.5">
              <div className="flex justify-between gap-2"><span>{num(l.quantity)}× {l.productName}</span><span className="num">{money(num(l.lineTotal))}</span></div>
              {(l.sizeName || l.addons) && <p className="ps-4 text-[11px] text-muted-foreground">{[l.sizeName, l.addons].filter(Boolean).join(" · ")}</p>}
            </div>
          ))}
        </div>
      ))}
      <div className="my-3 border-t border-dashed" />
      <div className="flex justify-between font-bold"><span>{t("Total", "الإجمالي")}</span><span className="num">{money(num(receipt.totalAmount))}</span></div>
      {receipt.payments.map((p, i) => (
        <div key={i} className="flex justify-between text-muted-foreground"><span>{p.method.toLowerCase().includes("cash") ? t("Cash", "نقدي") : t("Online", "أونلاين")}</span><span className="num">{money(num(p.amount))}</span></div>
      ))}
      <div className="mt-1 flex justify-between"><span>{t("Settlement", "التسوية")}</span>{mode ? <StatusBadge status={mode} /> : "—"}</div>
      <div className="flex justify-between"><span>{t("Remaining", "المتبقي")}</span><span className="num">{money(num(receipt.remainingAmount))}</span></div>
      {wifiLines.length > 0 && (
        <>
          <div className="my-3 border-t border-dashed" />
          {wifiLines.map((l, i) => (
            <div key={i} className="rounded-xl bg-tint p-3 text-center font-sans">
              <p className="flex items-center justify-center gap-1.5 text-xs font-semibold text-muted-foreground"><Wifi className="size-3.5" />{t("WiFi access", "دخول الواي فاي")}</p>
              <p className="mt-1 font-mono text-xl font-bold tracking-[0.25em] text-primary" dir="ltr">{l.wifiCode}</p>
              <p className="text-[11px] text-muted-foreground">{t("One unique token for this purchase.", "كود فريد واحد لهذه الباقة.")}</p>
            </div>
          ))}
        </>
      )}
    </div>
  );
}
