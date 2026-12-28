import { createFileRoute, Outlet } from "@tanstack/react-router";
import {
  BarChart3,
  Bell,
  BookOpen,
  Boxes,
  Building,
  ClipboardList,
  CreditCard,
  LayoutDashboard,
  Megaphone,
  Printer,
  QrCode,
  Settings,
  Sparkles,
  Store,
  Users,
  Wallet,
  Wifi,
} from "lucide-react";
import { AppShell } from "@/components/app/AppShell";
import { RoleGate } from "@/components/app/RoleGate";
import { BranchFilter } from "@/components/owner/BranchFilter";
import { useOwnerScope } from "@/components/owner/scope";
import {
  isPendingOrder,
  listAll,
  listByBranches,
  statusKey,
  useTQuery,
  type OrderItem,
} from "@/components/owner/api";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/owner")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Owner portal | EspressoOS" },
      {
        name: "description",
        content:
          "Run your café: dashboard, orders and bills, menu, tables and QR, WiFi, staff, inventory, reports and AI insights.",
      },
      { property: "og:title", content: "EspressoOS owner portal" },
      { property: "og:description", content: "Everything a café owner needs in one workspace." },
    ],
  }),
  component: OwnerLayout,
});

interface AlertItem {
  id: string;
  state: string;
}

function OwnerLayout() {
  const { t } = useI18n();
  const { cafeName, branchId, scopeBranchIds } = useOwnerScope();
  // Badges poll (realtime still in progress on the backend).
  const ordersQ = useTQuery<OrderItem[]>(
    ["owner", "orders", branchId ?? "all"],
    () => listByBranches<OrderItem>("/orders", scopeBranchIds),
    { enabled: scopeBranchIds.length > 0, refetchInterval: 15_000 },
  );
  const alertsQ = useTQuery<AlertItem[]>(
    ["owner", "inventory-alerts", "open", branchId ?? "all"],
    () =>
      listAll<AlertItem>("/inventory/alerts", {
        ...(branchId ? { BranchId: branchId } : {}),
        State: "Open",
      }),
    { refetchInterval: 60_000 },
  );
  const pending = (ordersQ.data ?? []).filter((o) => isPendingOrder(o.status)).length;
  const alerts = (alertsQ.data ?? []).filter((a) => statusKey(a.state) === "open").length;
  return (
    <RoleGate allow={["owner"]}>
      <AppShell
        title={cafeName}
        subtitle={t("Owner portal", "بوابة المالك")}
        audience="owner"
        headerExtra={<BranchFilter className="hidden h-10 w-auto min-w-40 gap-2 md:flex" />}
        groups={[
          {
            items: [
              {
                to: "/owner",
                label: t("Overview", "نظرة عامة"),
                icon: LayoutDashboard,
                exact: true,
              },
              { to: "/owner/notifications", label: t("Notifications", "الإشعارات"), icon: Bell },
            ],
          },
          {
            label: t("Operations", "التشغيل"),
            items: [
              {
                to: "/owner/orders",
                label: t("Orders", "الطلبات"),
                icon: ClipboardList,
                badge: pending,
              },
              {
                to: "/owner/payments",
                label: t("Bills & payments", "الفواتير والمدفوعات"),
                icon: Wallet,
              },
              {
                to: "/owner/inventory",
                label: t("Inventory", "المخزون"),
                icon: Boxes,
                badge: alerts,
              },
              { to: "/owner/staff", label: t("Staff & attendance", "الفريق والحضور"), icon: Users },
              {
                to: "/owner/printing",
                label: t("Printing & stations", "الطباعة والمحطات"),
                icon: Printer,
              },
            ],
          },
          {
            label: t("Menu & venue", "القائمة والمكان"),
            items: [
              { to: "/owner/menu", label: t("Menu", "القائمة"), icon: BookOpen },
              { to: "/owner/tables", label: t("Tables & QR", "الطاولات والأكواد"), icon: QrCode },
              { to: "/owner/branches", label: t("Branches", "الفروع"), icon: Building },
              { to: "/owner/wifi", label: t("WiFi", "الواي فاي"), icon: Wifi },
              {
                to: "/owner/promotions",
                label: t("Promotions & refunds", "العروض والاسترداد"),
                icon: Megaphone,
              },
            ],
          },
          {
            label: t("Insights", "الرؤى"),
            items: [
              { to: "/owner/reports", label: t("Reports", "التقارير"), icon: BarChart3 },
              { to: "/owner/insights", label: t("AI insights", "رؤى ذكية"), icon: Sparkles },
            ],
          },
          {
            label: t("Account", "الحساب"),
            items: [
              { to: "/owner/profile", label: t("Café profile", "ملف المقهى"), icon: Store },
              { to: "/owner/settings", label: t("Settings", "الإعدادات"), icon: Settings },
              { to: "/owner/subscription", label: t("Subscription", "الاشتراك"), icon: CreditCard },
            ],
          },
        ]}
      >
        <Outlet />
      </AppShell>
    </RoleGate>
  );
}
