import { createFileRoute, Outlet } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Activity, Building2, CreditCard, Inbox, LayoutDashboard, Rocket, Settings } from "lucide-react";
import { AppShell } from "@/components/app/AppShell";
import { RoleGate } from "@/components/app/RoleGate";
import { useI18n } from "@/lib/i18n";
import { api } from "@/lib/api/client";
import type { OffsetPage, OnboardingRequestListItem } from "@/components/onboarding/shared";

export const Route = createFileRoute("/admin")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Super Admin — Platform console | EspressoOS" },
      { name: "description", content: "EspressoOS platform administration: tenants, onboarding approvals, subscriptions and provisioning." },
      { property: "og:title", content: "EspressoOS Super Admin console" },
      { property: "og:description", content: "Approve cafés, monitor subscriptions and provisioning." },
    ],
  }),
  component: AdminLayout,
});

function AdminLayout() {
  const { t } = useI18n();
  const me = useQuery({
    queryKey: ["admin-me"],
    queryFn: () => api<{ id: string; email: string; roles: string[] }>("/api/v1/admin/me"),
    retry: false,
  });
  // Badge counts from the real onboarding list (totalCount with PageSize=1).
  const pendingQ = useQuery({
    queryKey: ["admin-requests-count", "PaidAwaitingReview"],
    queryFn: () => api<OffsetPage<OnboardingRequestListItem>>(
      "/api/v1/admin/onboarding-requests?State=PaidAwaitingReview&Page=1&PageSize=1&IncludeTotalCount=true",
    ),
    retry: false,
  });
  const approvedQ = useQuery({
    queryKey: ["admin-requests-count", "Approved"],
    queryFn: () => api<OffsetPage<OnboardingRequestListItem>>(
      "/api/v1/admin/onboarding-requests?State=Approved&Page=1&PageSize=1&IncludeTotalCount=true",
    ),
    retry: false,
  });
  const pending = pendingQ.data?.totalCount ?? 0;
  // No provisioning-progress endpoint yet; approved requests are the closest
  // real signal for the provisioning queue (gap Q-A3).
  const prov = approvedQ.data?.totalCount ?? 0;
  return (
    <RoleGate allow={["super_admin"]}>
      <AppShell
        title={t("Platform console", "لوحة المنصة")}
        subtitle={me.data?.email ?? t("Super Admin", "مدير المنصة")}
        audience="super_admin"
        groups={[
          { items: [{ to: "/admin", label: t("Overview", "نظرة عامة"), icon: LayoutDashboard, exact: true }] },
          {
            label: t("Onboarding", "الانضمام"),
            items: [
              { to: "/admin/requests", label: t("Onboarding requests", "طلبات الانضمام"), icon: Inbox, badge: pending },
              { to: "/admin/provisioning", label: t("Provisioning", "التجهيز"), icon: Rocket, badge: prov },
            ],
          },
          {
            label: t("Platform", "المنصة"),
            items: [
              { to: "/admin/tenants", label: t("Tenants", "المستأجرون"), icon: Building2 },
              { to: "/admin/subscriptions", label: t("Subscriptions", "الاشتراكات"), icon: CreditCard },
              { to: "/admin/audit", label: t("Activity & audit", "النشاط والتدقيق"), icon: Activity },
              { to: "/admin/settings", label: t("Settings", "الإعدادات"), icon: Settings },
            ],
          },
        ]}
      >
        <Outlet />
      </AppShell>
    </RoleGate>
  );
}
