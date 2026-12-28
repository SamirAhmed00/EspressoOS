import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/app/PageHeader";
import { OrderFeed } from "@/components/orders/OrderFeed";
import { OpsExtras } from "@/components/owner/OpsExtras";
import { useOwnerScope } from "@/components/owner/scope";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/owner/orders")({
  validateSearch: (s: Record<string, unknown>): { order?: string } =>
    typeof s.order === "string" ? { order: s.order } : {},
  component: OwnerOrders,
});

function OwnerOrders() {
  const { t } = useI18n();
  const { branchId } = useOwnerScope();
  const { order } = Route.useSearch();
  return (
    <>
      <PageHeader
        title={t("Orders & billing", "الطلبات والفواتير")}
        description={t(
          "Guest QR and captain-assisted orders share one feed. Order state and payment state are tracked separately. The feed refreshes automatically every few seconds.",
          "طلبات الضيوف وطلبات الكابتن في شاشة واحدة. حالة الطلب وحالة الدفع منفصلتان. تتحدث الشاشة تلقائيًا كل بضع ثوانٍ.",
        )}
      />
      <OrderFeed
        key={order ?? "feed"}
        branchId={branchId}
        initialOpen={order}
        defaultDate={order ? "all" : "today"}
      />
      <OpsExtras />
    </>
  );
}
