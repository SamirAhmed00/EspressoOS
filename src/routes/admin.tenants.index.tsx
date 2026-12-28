import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Building2 } from "lucide-react";
import { PageHeader } from "@/components/app/PageHeader";
import { SearchInput } from "@/components/app/SearchInput";
import { EmptyState } from "@/components/app/EmptyState";
import { Field } from "@/components/app/Field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useI18n } from "@/lib/i18n";
import { PUBLIC_PLANS, isUuid } from "@/components/onboarding/shared";

export const Route = createFileRoute("/admin/tenants/")({ component: Tenants });

/**
 * No admin tenants-list endpoint exists yet (only per-tenant subscription),
 * so the directory shows an honest unavailable state and offers manual
 * tenant-ID entry to reach the (real) tenant record (backend-plan Q-A1).
 */
function Tenants() {
  const { t, L } = useI18n();
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("all");
  const [plan, setPlan] = useState("all");
  const [tenantId, setTenantId] = useState("");
  const [idErr, setIdErr] = useState("");
  return (
    <>
      <PageHeader title={t("Tenant directory", "دليل المستأجرين")} description={t("Each tenant is an isolated café environment with its own database.", "كل مستأجر بيئة مقهى مستقلة بقاعدة بيانات خاصة.")} />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <SearchInput value={q} onChange={setQ} placeholder={t("Search tenants…", "ابحث في المستأجرين…")} />
        <Select value={status} onValueChange={setStatus} disabled><SelectTrigger className="sm:w-48"><SelectValue /></SelectTrigger><SelectContent>
          <SelectItem value="all">{t("All statuses", "كل الحالات")}</SelectItem><SelectItem value="active">{t("Active", "نشط")}</SelectItem><SelectItem value="suspended">{t("Suspended", "معلّق")}</SelectItem><SelectItem value="past_due">{t("Past due", "متأخر السداد")}</SelectItem>
        </SelectContent></Select>
        <Select value={plan} onValueChange={setPlan} disabled><SelectTrigger className="sm:w-48"><SelectValue /></SelectTrigger><SelectContent>
          <SelectItem value="all">{t("All plans", "كل الباقات")}</SelectItem>{PUBLIC_PLANS.map((p) => <SelectItem key={p.id} value={p.id}>{L(p.name)}</SelectItem>)}
        </SelectContent></Select>
      </div>
      <EmptyState icon={Building2} title={t("Tenant directory isn't available yet", "دليل المستأجرين غير متاح بعد")}
        description={t("The backend doesn't expose a tenants list yet, so the filters above are disabled. If you know a tenant ID (for example from an approval), open its record directly:", "الباك إند لا يعرض قائمة مستأجرين بعد، لذا الفلاتر أعلاه معطلة. إذا كنت تعرف معرّف مستأجر (من اعتماد مثلًا)، افتح سجله مباشرة:")}
        action={
          <form className="flex w-full max-w-md flex-col gap-3 sm:flex-row sm:items-start" onSubmit={(e) => {
            e.preventDefault();
            if (!isUuid(tenantId)) { setIdErr(t("Enter a valid tenant ID.", "أدخل معرّف مستأجر صحيحًا.")); return; }
            navigate({ to: "/admin/tenants/$id", params: { id: tenantId.trim() } });
          }}>
            <Field label={t("Tenant ID", "معرّف المستأجر")} htmlFor="tenantId" error={idErr} className="flex-1 text-start">
              <Input id="tenantId" dir="ltr" value={tenantId} onChange={(e) => { setTenantId(e.target.value); setIdErr(""); }} aria-invalid={!!idErr} />
            </Field>
            <Button type="submit" className="sm:mt-7">{t("Open tenant", "فتح المستأجر")}</Button>
          </form>
        } />
    </>
  );
}
