import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Receipt, Search, Wifi } from "lucide-react";
import { PageHeader, Section } from "@/components/app/PageHeader";
import { StatusBadge } from "@/components/app/StatusBadge";
import { EmptyState } from "@/components/app/EmptyState";
import { SearchInput } from "@/components/app/SearchInput";
import { RoleGate } from "@/components/app/RoleGate";
import { StaffBillPanel } from "@/components/staff/BillPanel";
import { useStaffScope } from "@/components/staff/scope";
import { staffApi, num, isToday, POLL_MS } from "@/components/staff/api";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/lib/i18n";
import { formatMinutes } from "@/lib/duration";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/staff/bills")({ component: () => <RoleGate allow={["captain"]}><Bills /></RoleGate> });

function Bills() {
  const { t, money, relative } = useI18n();
  const { branch, cafeName } = useStaffScope();
  const [q, setQ] = useState("");
  const [show, setShow] = useState<"open" | "paid">("open");
  const [sel, setSel] = useState<string | null>(null);
  const [tok, setTok] = useState("");

  const billsQ = useQuery({
    queryKey: ["staff", "bills", branch?.id, show], enabled: !!branch, refetchInterval: POLL_MS,
    queryFn: () => staffApi.bills(branch!.id, show === "open" ? "Open" : "Closed"),
  });
  const paymentsQ = useQuery({
    queryKey: ["staff", "payments-pending", branch?.id], enabled: !!branch, refetchInterval: POLL_MS,
    queryFn: () => staffApi.payments(branch!.id, undefined, "PendingReview"),
  });
  const pendingBills = new Set((paymentsQ.data?.items ?? []).map((p) => p.billId));
  const rows = (billsQ.data?.items ?? [])
    .filter((b) => show === "open" || isToday(b.closedAt ?? b.openedAt))
    .filter((b) => !q || `${b.tableNumber ?? ""} ${b.publicReference}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => Number(pendingBills.has(b.id)) - Number(pendingBills.has(a.id)) || a.openedAt.localeCompare(b.openedAt));
  const selected = rows.find((b) => b.id === sel) ?? rows[0];
  const detailQ = useQuery({
    queryKey: ["staff", "bill", selected?.id], enabled: !!selected, refetchInterval: POLL_MS,
    queryFn: () => staffApi.bill(selected!.id),
  });
  const detail = detailQ.data;
  const issuedQ = useQuery({
    queryKey: ["staff", "wifi-issued", branch?.id], enabled: !!branch && tok.trim().length >= 4,
    queryFn: () => staffApi.wifiIssued(branch!.id),
  });
  const found = tok.trim().length >= 4
    ? (issuedQ.data?.items ?? []).find((w) => w.code?.toLowerCase() === tok.trim().toLowerCase())
    : undefined;

  return (
    <>
      <PageHeader title={t("Bills & payments", "الفواتير والمدفوعات")} description={t("Record cash, confirm guest cash requests and settle split (Hybrid) bills.", "سجل النقدية وأكد طلبات الدفع النقدي وسوِّ الفواتير المختلطة.")} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_420px]">
        <section>
          <div className="mb-4 flex flex-col gap-2 sm:flex-row">
            <SearchInput value={q} onChange={setQ} placeholder={t("Table or bill reference…", "طاولة أو مرجع فاتورة…")} className="sm:max-w-xs" />
            <div className="inline-flex rounded-xl bg-muted p-1">{(["open", "paid"] as const).map((k) => <button key={k} onClick={() => { setShow(k); setSel(null); }} className={cn("press rounded-lg px-4 py-1.5 text-sm font-semibold", show === k ? "bg-card shadow-card" : "text-muted-foreground")}>{k === "open" ? t("Open", "مفتوحة") : t("Paid", "مدفوعة")}</button>)}</div>
          </div>
          {billsQ.isError ? <p role="alert" className="rounded-2xl bg-danger-soft p-4 text-sm text-destructive">{(billsQ.error as Error).message}</p>
          : rows.length === 0 ? <EmptyState icon={Receipt} title={billsQ.isLoading ? t("Loading…", "جارٍ التحميل…") : show === "open" ? t("No open bills", "لا توجد فواتير مفتوحة") : t("No paid bills yet today", "لا توجد فواتير مدفوعة اليوم")} /> : (
            <ul className="space-y-2">
              {rows.map((b) => {
                const remaining = num(b.remainingAmount), paid = num(b.paidAmount);
                return (
                  <li key={b.id}>
                    <button onClick={() => setSel(b.id)} className={cn("press surface-card flex w-full items-center gap-3 p-3.5 text-start", selected?.id === b.id && "ring-2 ring-secondary")}>
                      <span className="num grid size-11 shrink-0 place-items-center rounded-xl bg-chip font-bold text-primary">{b.tableNumber ?? "—"}</span>
                      <div className="min-w-0 flex-1"><p className="truncate font-semibold" dir="ltr">{b.publicReference}</p><p className="text-xs text-muted-foreground">{relative(b.openedAt)} · <StatusBadge status={b.status.toLowerCase() === "closed" ? "fully_paid" : "unpaid"} label={b.status} className="ms-1" /></p></div>
                      <div className="text-end"><p className="num font-bold">{money(remaining > 0 ? remaining : num(b.totalAmount))}</p>{pendingBills.has(b.id) ? <StatusBadge status="pay_pending" label={t("Cash requested", "طلب نقدي")} /> : <StatusBadge status={remaining <= 0 ? "fully_paid" : paid > 0 ? "partial" : "unpaid"} />}</div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
        <div className="space-y-6">
          <Section title={selected ? t(`Bill · Table ${selected.tableNumber ?? "—"}`, `فاتورة · طاولة ${selected.tableNumber ?? "—"}`) : t("Bill", "الفاتورة")}>
            {selected && branch ? (
              <>
                {detail && (
                  <ul className="mb-4 space-y-1 text-sm">
                    {detail.groups.flatMap((g) => g.orders.map((o) => (
                      <li key={o.id} className="flex justify-between"><span>#{num(o.orderNumber)}{g.guestDisplayName ? ` · ${g.guestDisplayName}` : ""}</span><span className="num">{money(num(o.totalAmount))}</span></li>
                    )))}
                  </ul>
                )}
                {/* BillDetail has no tableNumber live; merge it from the list item so the receipt keeps it. */}
                <StaffBillPanel key={selected.id} bill={detail ? { ...detail, tableNumber: detail.tableNumber ?? selected.tableNumber } : selected} branchId={branch.id} cafeName={cafeName} branchName={branch.name} />
              </>
            ) : <p className="text-sm text-muted-foreground">{t("Select a bill.", "اختر فاتورة.")}</p>}
          </Section>
          <Section title={t("WiFi token lookup", "البحث عن كود واي فاي")}>
            <div className="relative"><Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input dir="ltr" className="ps-9 font-mono uppercase" value={tok} onChange={(e) => setTok(e.target.value)} placeholder="ABCD1234" /></div>
            {tok.trim().length >= 4 && (found ? (
              <div className="row-in mt-3 flex items-center gap-3 rounded-xl bg-tint p-3 text-sm"><Wifi className="size-5 text-secondary" /><div className="flex-1"><p className="font-semibold">{found.packageName} · #{num(found.orderNumber)}</p><p className="text-xs text-muted-foreground">{formatMinutes(num(found.durationMinutes), { hour: t("h", "ساعة"), minute: t("min", "دقيقة") })}{found.issuedAt ? ` · ${relative(found.issuedAt)}` : ""}</p></div><StatusBadge status={found.status.toLowerCase() === "released" ? "issued" : "pay_pending"} label={found.status} /></div>
            ) : <p className="mt-3 text-sm text-muted-foreground">{issuedQ.isLoading ? t("Searching…", "جارٍ البحث…") : t("No token matches this code.", "لا يوجد كود مطابق.")}</p>)}
          </Section>
        </div>
      </div>
    </>
  );
}
