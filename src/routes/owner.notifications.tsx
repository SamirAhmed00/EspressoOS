import { createFileRoute } from "@tanstack/react-router";
import { Bell } from "lucide-react";
import { PageHeader, Section } from "@/components/app/PageHeader";
import { EmptyState } from "@/components/app/EmptyState";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/owner/notifications")({
  head: () => ({
    meta: [
      { title: "Notifications | EspressoOS" },
      {
        name: "description",
        content: "New orders, payment issues and stock alerts for your café.",
      },
      { property: "og:title", content: "Notifications | EspressoOS" },
      {
        property: "og:description",
        content: "New orders, payment issues and stock alerts for your café.",
      },
    ],
  }),
  component: OwnerNotifications,
});

// No tenant notifications endpoint exists in the backend yet (backend-plan item).
// Honest empty state instead of demo notifications; order/stock badges in the
// sidebar already surface the urgent items via polling.
function OwnerNotifications() {
  const { t } = useI18n();
  return (
    <>
      <PageHeader
        title={t("Notifications", "الإشعارات")}
        description={t(
          "New orders, payment issues, stock alerts and platform notices for your café.",
          "الطلبات الجديدة ومشكلات الدفع وتنبيهات المخزون وإشعارات المنصة لمقهاك.",
        )}
      />
      <Section>
        <EmptyState
          icon={Bell}
          title={t("Notifications aren't available yet", "الإشعارات غير متاحة بعد")}
          description={t(
            "The backend doesn't expose tenant notifications yet. Pending orders and stock alerts still appear as badges in the sidebar, and the orders feed refreshes automatically.",
            "لا يوفر الباك إند إشعارات للمقهى بعد. الطلبات المعلقة وتنبيهات المخزون تظهر كشارات في القائمة الجانبية، وشاشة الطلبات تتحدث تلقائيًا.",
          )}
        />
      </Section>
    </>
  );
}
