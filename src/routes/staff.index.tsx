import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { BellRing, Check, ConciergeBell, PlusCircle, Volume2, VolumeX, Wifi } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/app/PageHeader";
import { StatusBadge } from "@/components/app/StatusBadge";
import { RoleGate } from "@/components/app/RoleGate";
import { StaffOrderDetailSheet } from "@/components/staff/OrderDetailSheet";
import { useNewOrderAlert } from "@/components/staff/useNewOrderAlert";
import { useStaffScope } from "@/components/staff/scope";
import { staffApi, normalizeStatus, num, isToday, useOrders, useInvalidateStaff, POLL_MS, type OrderFeedItem } from "@/components/staff/api";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/staff/")({ component: () => <RoleGate allow={["captain"]}><CaptainBoard /></RoleGate> });

const COLS = [
  { key: "pending", en: "New", ar: "جديدة" },
  { key: "progress", en: "In progress", ar: "قيد التنفيذ" },
  { key: "ready", en: "Ready to serve", ar: "جاهزة للتقديم" },
  { key: "served", en: "Served today", ar: "قُدّمت اليوم" },
] as const;

function CaptainBoard() {
  const { t, money, relative } = useI18n();
  const { branch, cafeName } = useStaffScope();
  const invalidate = useInvalidateStaff();
  const [open, setOpen] = useState<OrderFeedItem | null>(null);
  const [sound, setSound] = useState(true);
  const [mobileCol, setMobileCol] = useState<(typeof COLS)[number]["key"]>("pending");
  const ordersQ = useOrders(branch?.id);
  const billsQ = useQuery({
    queryKey: ["staff", "bills-open", branch?.id], enabled: !!branch, refetchInterval: POLL_MS,
    queryFn: () => staffApi.bills(branch!.id, "Open"),
  });
  const paymentsQ = useQuery({
    queryKey: ["staff", "payments-pending", branch?.id], enabled: !!branch, refetchInterval: POLL_MS,
    queryFn: () => staffApi.payments(branch!.id, undefined, "PendingReview"),
  });
  const today = (ordersQ.data?.items ?? []).filter((o) => isToday(o.submittedAt));
  const pending = today.filter((o) => normalizeStatus(o.status) === "pending");
  const flash = useNewOrderAlert(pending.length, sound);
  const col = (k: string) => today.filter((o) => {
    const s = normalizeStatus(o.status);
    return k === "pending" ? s === "pending" : k === "progress" ? s === "accepted" || s === "preparing" : s === k;
  }).sort((a, b) => (k === "served" ? b.submittedAt.localeCompare(a.submittedAt) : a.submittedAt.localeCompare(b.submittedAt)));
  const cashWaiting = (paymentsQ.data?.items ?? []).filter((p) => p.method.toLowerCase().includes("cash"));
  // Feed items carry no billId/paid flag: an open bill on the same table with a
  // remaining balance means unpaid; otherwise treat as paid (see report).
  const openBillTables = new Set((billsQ.data?.items ?? []).filter((b) => num(b.remainingAmount) > 0).map((b) => b.tableNumber));

  const accept = async (o: OrderFeedItem) => {
    try { await staffApi.accept(o.id); invalidate(); toast.success(t(`#${num(o.orderNumber)} accepted — ticket sent`, `تم قبول #${num(o.orderNumber)} وإرسال التذكرة`)); }
    catch (e) { toast.error(e instanceof Error ? e.message : t("Something went wrong", "حدث خطأ")); }
  };

  const Card = ({ o }: { o: OrderFeedItem }) => {
    const status = normalizeStatus(o.status);
    const fullyPaid = o.tableNumber == null || !openBillTables.has(o.tableNumber);
    return (
      <li className="row-in">
        <div className={cn("surface-card p-3.5 transition-shadow", status === "pending" && "border-warning/60 ring-2 ring-warning/25")}>
          <button className="w-full text-start" onClick={() => setOpen(o)}>
            <div className="flex items-center justify-between gap-2"><p className="text-lg font-bold">{t("Table", "طاولة")} <span className="num">{o.tableNumber ?? "—"}</span></p><span className="num text-xs text-muted-foreground">#{num(o.orderNumber)}</span></div>
            <p className="text-xs text-muted-foreground">{relative(o.submittedAt)}{o.guestDisplayName && ` · ${o.guestDisplayName}`}</p>
            <ul className="mt-2 space-y-0.5 text-sm">{o.items.slice(0, 4).map((i, ix) => <li key={ix} className="flex justify-between gap-2"><span className="truncate"><span className="num">{num(i.quantity)}</span>× {i.productName}</span></li>)}{o.items.length > 4 && <li className="text-xs text-muted-foreground">+{o.items.length - 4}</li>}</ul>
            {o.items.some((i) => i.stationName?.toLowerCase().includes("wifi")) && <p className="mt-1 inline-flex items-center gap-1 text-xs text-info"><Wifi className="size-3" />WiFi</p>}
          </button>
          <div className="mt-3 flex items-center gap-2 border-t pt-3">
            <span className="num text-sm font-bold">{money(num(o.totalAmount))}</span>
            <span className={cn("text-[11px] font-semibold", fullyPaid ? "text-success" : "text-warning")}>{fullyPaid ? t("Paid", "مدفوع") : t("Unpaid", "غير مدفوع")}</span>
            <div className="ms-auto flex gap-1.5">
              {status === "pending" && <><Button size="sm" variant="ghost" onClick={() => setOpen(o)}>{t("Review", "مراجعة")}</Button><Button size="sm" variant="success" onClick={() => void accept(o)}><Check />{t("Accept", "قبول")}</Button></>}
              {status === "ready" && <Button size="sm" disabled title={t("Served transition isn't in the backend yet", "حالة التقديم غير متاحة في الباك إند بعد")}><ConciergeBell />{t("Served", "تم")}</Button>}
            </div>
          </div>
        </div>
      </li>
    );
  };

  return (
    <>
      <PageHeader title={t("Live orders", "الطلبات المباشرة")} description={`${branch?.name ?? ""} · ${t("today", "اليوم")}`}
        actions={<>
          <Button variant="ghost" size="icon" onClick={() => setSound(!sound)} aria-pressed={sound} aria-label={sound ? t("Mute alerts", "كتم التنبيه") : t("Unmute alerts", "تشغيل التنبيه")}>{sound ? <Volume2 /> : <VolumeX />}</Button>
          <Button asChild><Link to="/staff/new-order"><PlusCircle />{t("Assisted order", "طلب لعميل")}</Link></Button>
        </>} />
      {ordersQ.isError && <p role="alert" className="mb-4 rounded-2xl bg-danger-soft p-3 text-sm text-destructive">{(ordersQ.error as Error).message}</p>}
      {flash && <div role="status" className="row-in mb-4 flex items-center gap-3 rounded-2xl bg-warning-soft p-3 text-sm font-semibold text-warning"><BellRing className="icon-pop size-5" />{t("New order received!", "وصل طلب جديد!")}</div>}
      {cashWaiting.length > 0 && (
        <Link to="/staff/bills" className="row-in mb-4 flex items-center gap-3 rounded-2xl border border-info/30 bg-info-soft p-3 text-sm text-info">
          <BellRing className="size-5" /><span className="flex-1 font-semibold">{t(`${cashWaiting.length} guest(s) waiting to pay cash`, `${cashWaiting.length} ضيف ينتظر الدفع نقدًا`)}</span><span className="text-xs underline">{t("Go to bills", "الفواتير")}</span>
        </Link>
      )}
      <div className="mb-3 flex gap-1 overflow-x-auto rounded-xl bg-muted p-1 lg:hidden">
        {COLS.map((c) => <button key={c.key} onClick={() => setMobileCol(c.key)} className={cn("press flex-1 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold", mobileCol === c.key ? "bg-card shadow-card" : "text-muted-foreground")}>{t(c.en, c.ar)} <span className="num">({col(c.key).length})</span></button>)}
      </div>
      <div className="grid gap-4 lg:grid-cols-4">
        {COLS.map((c) => (
          <section key={c.key} className={cn("min-w-0", mobileCol !== c.key && "hidden lg:block")} aria-label={t(c.en, c.ar)}>
            <div className="mb-3 hidden items-center justify-between lg:flex"><h2 className="font-bold">{t(c.en, c.ar)}</h2><StatusBadge status={c.key === "progress" ? "preparing" : c.key} label={String(col(c.key).length)} /></div>
            <ul className="space-y-3">{col(c.key).slice(0, c.key === "served" ? 8 : 50).map((o) => <Card key={o.id} o={o} />)}</ul>
            {col(c.key).length === 0 && <p className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground">{ordersQ.isLoading ? t("Loading…", "جارٍ التحميل…") : t("Nothing here", "لا يوجد")}</p>}
          </section>
        ))}
      </div>
      {branch && <StaffOrderDetailSheet order={open} branchId={branch.id} cafeName={cafeName} branchName={branch.name} onOpenChange={(v) => !v && setOpen(null)} />}
    </>
  );
}
