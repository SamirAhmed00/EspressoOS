import { createFileRoute, Outlet } from "@tanstack/react-router";
import { Loader2, QrCode } from "lucide-react";
import { GuestFrame, GuestMessage } from "@/components/guest/GuestFrame";
import { parseGuestLink, useGuestContext } from "@/components/guest/api";
import { useI18n } from "@/lib/i18n";

// Guest URL format: /t/{slug}?v={qrCode} (see components/guest/api.ts).
export const Route = createFileRoute("/t/$tableId")({
  ssr: false,
  validateSearch: (s: Record<string, unknown>): { v?: string } => ({ v: typeof s.v === "string" ? s.v : undefined }),
  head: () => ({
    meta: [
      { title: "Table menu | EspressoOS" },
      { name: "description", content: "Browse the café menu, order from your table and pay by cash or online — no app download needed." },
      { property: "og:title", content: "Order from your table" },
      { property: "og:description", content: "Scan, order and pay from your phone with EspressoOS." },
    ],
  }),
  component: GuestLayout,
});

function GuestLayout() {
  const { t } = useI18n();
  const { tableId } = Route.useParams();
  const { v } = Route.useSearch();
  const link = parseGuestLink(tableId, v);
  const ctxQ = useGuestContext(link);

  if (!link) {
    return <div className="min-h-screen bg-cream-gradient"><GuestMessage icon={<QrCode className="size-7" />} title={t("We couldn't find this table", "تعذر العثور على هذه الطاولة")} body={t("This QR code isn't linked to an active table. Please ask a staff member for help.", "كود QR هذا غير مرتبط بطاولة نشطة. من فضلك اطلب مساعدة أحد الموظفين.")} /></div>;
  }
  if (ctxQ.isLoading) {
    return <div className="min-h-screen bg-cream-gradient"><GuestMessage icon={<Loader2 className="size-7 animate-spin" />} title={t("Opening your table…", "جارٍ فتح طاولتك…")} body={t("One moment.", "لحظة واحدة.")} /></div>;
  }
  if (ctxQ.isError || !ctxQ.data) {
    return (
      <GuestFrame cafeName="EspressoOS">
        <GuestMessage icon={<QrCode className="size-7" />} title={t("This QR code has been replaced", "تم استبدال كود QR هذا")} body={t("The café issued a new code for this table. Please scan the QR currently on your table or ask a staff member.", "أصدر المقهى كودًا جديدًا لهذه الطاولة. امسح الكود الموجود حاليًا على الطاولة أو اطلب أحد الموظفين.")} />
      </GuestFrame>
    );
  }
  return <Outlet />;
}
