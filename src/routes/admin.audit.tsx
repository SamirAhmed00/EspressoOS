import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { History } from "lucide-react";
import { PageHeader } from "@/components/app/PageHeader";
import { SearchInput } from "@/components/app/SearchInput";
import { EmptyState } from "@/components/app/EmptyState";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/admin/audit")({ component: Audit });

/**
 * No platform audit-log endpoint exists yet (admin notifications are shown
 * on the overview instead — they are delivery attempts, not an audit log).
 * Honest unavailable state; backend-plan item Q-A2.
 */
function Audit() {
  const { t } = useI18n();
  const [q, setQ] = useState("");
  return (
    <>
      <PageHeader title={t("Platform activity & audit", "نشاط المنصة والتدقيق")} description={t("Sensitive platform actions are recorded with actor and time.", "تُسجل الإجراءات الحساسة بالمنفذ والوقت.")} actions={<SearchInput value={q} onChange={setQ} placeholder={t("Search activity…", "ابحث في النشاط…")} />} />
      <EmptyState icon={History} title={t("Audit log isn't available yet", "سجل التدقيق غير متاح بعد")}
        description={t("The backend doesn't expose a platform audit log yet, so there's nothing to search here. Notification delivery attempts are on the platform overview.", "الباك إند لا يعرض سجل تدقيق للمنصة بعد، فلا يوجد ما يُبحث عنه هنا. محاولات إرسال الإشعارات موجودة في نظرة المنصة العامة.")} />
    </>
  );
}
