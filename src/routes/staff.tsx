import { useEffect, useState } from "react";
import { createFileRoute, Outlet } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ChefHat, ClipboardList, Clock, PlusCircle, Receipt } from "lucide-react";
import { AppShell, type NavItem } from "@/components/app/AppShell";
import { RoleGate } from "@/components/app/RoleGate";
import { StatusBadge } from "@/components/app/StatusBadge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useI18n } from "@/lib/i18n";
import { useStaffScope } from "@/components/staff/scope";
import { staffApi, normalizeStatus, useOrders, isToday } from "@/components/staff/api";

export const Route = createFileRoute("/staff")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Staff workspace | EspressoOS" },
      { name: "description", content: "Live order feed, captain-assisted orders, bill settlement, station tickets and attendance for café staff." },
      { property: "og:title", content: "EspressoOS staff workspace" },
      { property: "og:description", content: "Fast tools for captains, baristas and kitchen staff." },
    ],
  }),
  component: StaffLayout,
});

function Clock2() {
  const { time } = useI18n();
  const [now, setNow] = useState(() => new Date().toISOString());
  useEffect(() => { const iv = setInterval(() => setNow(new Date().toISOString()), 30000); return () => clearInterval(iv); }, []);
  return <span className="num hidden text-sm font-semibold text-muted-foreground md:inline">{time(now)}</span>;
}

function StaffLayout() {
  const { t } = useI18n();
  const { me, branches, branch, setBranchId, cafeName, stationOnly, loading, error } = useStaffScope();
  const ordersQ = useOrders(branch?.id);
  const orders = ordersQ.data?.items ?? [];
  const pending = orders.filter((o) => normalizeStatus(o.status) === "pending").length;
  const active = orders.filter((o) => ["accepted", "preparing"].includes(normalizeStatus(o.status))).length;
  const attendanceQ = useQuery({
    queryKey: ["staff", "attendance", branch?.id, me?.userId], enabled: !!branch && !!me, refetchInterval: 60_000,
    queryFn: () => staffApi.attendance(branch!.id, me!.userId),
  });
  const onShift = (attendanceQ.data?.items ?? []).some((a) => isToday(a.checkInAt) && !a.checkOutAt);
  const items: NavItem[] = !stationOnly
    ? [
        { to: "/staff", label: t("Orders", "الطلبات"), icon: ClipboardList, exact: true, badge: pending },
        { to: "/staff/new-order", label: t("New order", "طلب جديد"), icon: PlusCircle },
        { to: "/staff/bills", label: t("Bills", "الفواتير"), icon: Receipt },
        { to: "/staff/kitchen", label: t("Stations", "المحطات"), icon: ChefHat, badge: active },
        { to: "/staff/attendance", label: t("Attendance", "الحضور"), icon: Clock },
      ]
    : [
        { to: "/staff/kitchen", label: t("Tickets", "التذاكر"), icon: ChefHat, badge: active },
        { to: "/staff/attendance", label: t("Attendance", "الحضور"), icon: Clock },
      ];
  return (
    <RoleGate allow={["captain", "barista"]}>
      <AppShell
        title={cafeName || t("Staff", "موظف")}
        subtitle={`${me?.fullName ?? t("Staff", "موظف")}${branch ? ` · ${branch.name}` : ""}`}
        audience="staff"
        scopeId={branch?.id}
        groups={[{ items }]}
        bottomNav={items}
        headerExtra={
          <div className="flex items-center gap-2">
            <Clock2 />
            {onShift ? <StatusBadge status="checked_in" /> : <StatusBadge status="absent" className="hidden sm:inline-flex" />}
            {branches.length > 1 && branch && (
              <Select value={branch.id} onValueChange={setBranchId}>
                <SelectTrigger className="h-9 w-36 text-xs" aria-label={t("Branch", "الفرع")}><SelectValue /></SelectTrigger>
                <SelectContent>{branches.map((b) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}</SelectContent>
              </Select>
            )}
          </div>
        }
      >
        {error && !branch ? (
          <p role="alert" className="rounded-2xl bg-danger-soft p-4 text-sm text-destructive">{error.message}</p>
        ) : loading && !branch ? (
          <p className="p-6 text-sm text-muted-foreground">{t("Loading…", "جارٍ التحميل…")}</p>
        ) : !branch ? (
          <p className="p-6 text-sm text-muted-foreground">{t("No active branch is assigned to your account yet.", "لا يوجد فرع نشط مرتبط بحسابك بعد.")}</p>
        ) : (
          <Outlet />
        )}
      </AppShell>
    </RoleGate>
  );
}
