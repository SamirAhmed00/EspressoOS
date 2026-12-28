import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { BellRing, CheckCheck, ChefHat, Play, Volume2, VolumeX, Wifi, WifiOff } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/app/PageHeader";
import { EmptyState } from "@/components/app/EmptyState";
import { StatusBadge } from "@/components/app/StatusBadge";
import { useStaffScope } from "@/components/staff/scope";
import { useNewOrderAlert } from "@/components/staff/useNewOrderAlert";
import { staffApi, normalizeStatus, num, useOrders, type OrderFeedItem } from "@/components/staff/api";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/staff/kitchen")({ component: Kitchen });

function useNow(ms = 15000) {
  const [n, setN] = useState(Date.now());
  useEffect(() => { const iv = setInterval(() => setN(Date.now()), ms); return () => clearInterval(iv); }, [ms]);
  return n;
}

/** Station tickets from the order feed (polling). Per-line / station status
 *  transitions have NO backend endpoint in OpenAPI v1 — lines show the order
 *  status and the advance buttons are disabled until that endpoint exists. */
function Kitchen() {
  const { t } = useI18n();
  const { branch } = useStaffScope();
  const [station, setStation] = useState<string>("all");
  const [online, setOnline] = useState(true);
  const [sound, setSound] = useState(true);
  const [frozen, setFrozen] = useState<OrderFeedItem[] | null>(null);
  const now = useNow();
  const ordersQ = useOrders(branch?.id);
  const stationsQ = useQuery({
    queryKey: ["staff", "stations", branch?.id], enabled: !!branch, staleTime: 60_000,
    queryFn: () => staffApi.stations(branch!.id),
  });
  const stationNames = [...new Set([
    ...(stationsQ.data?.items ?? []).map((s) => s.name),
    ...(ordersQ.data?.items ?? []).flatMap((o) => o.items.map((i) => i.stationName).filter(Boolean) as string[]),
  ])];
  const lineStatus = (o: OrderFeedItem) => {
    const s = normalizeStatus(o.status);
    return s === "ready" ? "ready" : s === "preparing" ? "preparing" : "queued";
  };
  const live = (ordersQ.data?.items ?? [])
    .filter((o) => ["accepted", "preparing", "ready"].includes(normalizeStatus(o.status)))
    .filter((o) => station === "all" || o.items.some((i) => i.stationName === station))
    .sort((a, b) => a.submittedAt.localeCompare(b.submittedAt));
  const orders = online ? live : frozen ?? live;
  const active = orders.filter((o) => normalizeStatus(o.status) !== "ready");
  const done = orders.filter((o) => !active.includes(o)).slice(-6).reverse();
  const flash = useNewOrderAlert(live.filter((o) => normalizeStatus(o.status) === "accepted").length, sound && online);
  const gapToast = () => toast.info(t("Line status updates aren't in the backend yet — tickets follow the order status.", "تحديث حالة الأصناف غير متاح في الباك إند بعد — التذاكر تتبع حالة الطلب."));

  const toggleConn = () => {
    if (online) { setFrozen(live); setOnline(false); toast.warning(t("Updates paused — showing last synced tickets.", "توقفت التحديثات — تُعرض آخر تذاكر متزامنة.")); }
    else { setOnline(true); setFrozen(null); toast.success(t("Reconnected — tickets synced", "تمت إعادة الاتصال ومزامنة التذاكر")); }
  };

  return (
    <>
      <PageHeader title={t("Station tickets", "تذاكر المحطة")} description={`${branch?.name ?? ""} · ${t("Tickets follow the order status", "التذاكر تتبع حالة الطلب")}`}
        actions={<>
          <div className="inline-flex rounded-xl bg-muted p-1">
            {["all", ...stationNames].map((s) => <button key={s} onClick={() => setStation(s)} className={cn("press rounded-lg px-3 py-1.5 text-sm font-semibold", station === s ? "bg-card shadow-card" : "text-muted-foreground")}>{s === "all" ? t("All", "الكل") : s}</button>)}
          </div>
          <Button variant="ghost" size="icon" onClick={() => setSound(!sound)} aria-label={sound ? t("Mute alerts", "كتم التنبيه") : t("Unmute alerts", "تشغيل التنبيه")}>{sound ? <Volume2 /> : <VolumeX />}</Button>
          <Button variant="outline" size="sm" onClick={toggleConn}>{online ? <><WifiOff />{t("Pause updates", "إيقاف التحديثات")}</> : <><Wifi />{t("Resume", "استئناف")}</>}</Button>
        </>} />
      {!online && <div role="status" className="row-in mb-4 flex items-center gap-3 rounded-2xl bg-danger-soft p-3 text-sm font-semibold text-destructive"><WifiOff className="size-5" />{t("Paused — showing last synced tickets. Updates are paused until you resume.", "متوقف — تُعرض آخر تذاكر متزامنة. التحديثات متوقفة حتى الاستئناف.")}</div>}
      {ordersQ.isError && online && <div role="alert" className="row-in mb-4 flex items-center gap-3 rounded-2xl bg-danger-soft p-3 text-sm font-semibold text-destructive"><WifiOff className="size-5" />{(ordersQ.error as Error).message}</div>}
      {flash && <div role="status" className="row-in mb-4 flex items-center gap-3 rounded-2xl bg-warning-soft p-3 text-sm font-semibold text-warning"><BellRing className="icon-pop size-5" />{t("New ticket!", "تذكرة جديدة!")}</div>}
      {active.length === 0 ? <EmptyState icon={ChefHat} title={t("All caught up", "لا توجد تذاكر")} description={t("New tickets appear here when captains accept orders.", "تظهر التذاكر هنا عند قبول الطلبات.")} /> : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {active.map((o) => {
            const lines = o.items.filter((i) => station === "all" || i.stationName === station);
            const mins = Math.max(0, Math.floor((now - new Date(o.submittedAt).getTime()) / 60000));
            const late = mins > 15;
            return (
              <li key={o.id} className={cn("row-in surface-card flex flex-col overflow-hidden", normalizeStatus(o.status) === "accepted" && "ring-2 ring-warning/30")}>
                <div className={cn("flex items-center justify-between px-4 py-3", late ? "bg-danger-soft" : "bg-tint")}>
                  <div><p className="text-lg font-bold">{t("Table", "طاولة")} <span className="num">{o.tableNumber ?? "—"}</span></p><p className="num text-xs text-muted-foreground">#{num(o.orderNumber)}{o.guestDisplayName && ` · ${o.guestDisplayName}`}</p></div>
                  <div className="text-end"><p className={cn("num text-lg font-bold", late && "text-destructive")}>{mins}′</p><p className="text-[11px] text-muted-foreground">{t("waiting", "انتظار")}</p></div>
                </div>
                <ul className="flex-1 divide-y">
                  {lines.map((i, ix) => (
                    <li key={ix}>
                      <button disabled={!online} onClick={gapToast} className={cn("press flex w-full items-start gap-3 px-4 py-3 text-start transition-colors disabled:opacity-60", lineStatus(o) === "ready" && "bg-success-soft/60")}>
                        <span className="num grid size-8 shrink-0 place-items-center rounded-lg bg-primary text-sm font-bold text-primary-foreground">{num(i.quantity)}</span>
                        <div className="min-w-0 flex-1">
                          <p className={cn("font-semibold", lineStatus(o) === "ready" && "line-through opacity-70")}>{i.productName}</p>
                          {(i.sizeName || i.addonNames.length > 0) && <p className="text-xs text-muted-foreground">{[i.sizeName, ...i.addonNames].filter(Boolean).join(" · ")}</p>}
                          {station === "all" && i.stationName && <p className="text-[11px] text-muted-foreground">{i.stationName}</p>}
                        </div>
                        <StatusBadge status={lineStatus(o)} />
                      </button>
                    </li>
                  ))}
                </ul>
                <div className="flex gap-2 border-t p-3">
                  <Button size="sm" variant="outline" className="flex-1" disabled={!online} onClick={gapToast}><Play />{t("Start all", "بدء الكل")}</Button>
                  <Button size="sm" variant="success" className="flex-1" disabled={!online} onClick={gapToast}><CheckCheck />{t("All ready", "الكل جاهز")}</Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {done.length > 0 && (
        <section className="mt-8"><h2 className="mb-3 font-bold">{t("Recently completed", "اكتملت مؤخرًا")}</h2>
          <ul className="flex flex-wrap gap-2">{done.map((o) => <li key={o.id} className="inline-flex items-center gap-2 rounded-full bg-success-soft px-3 py-1.5 text-sm"><span className="font-semibold">{t("Table", "طاولة")} <span className="num">{o.tableNumber ?? "—"}</span></span><span className="num text-xs text-muted-foreground">#{num(o.orderNumber)}</span><StatusBadge status={normalizeStatus(o.status)} /></li>)}</ul>
        </section>
      )}
    </>
  );
}
