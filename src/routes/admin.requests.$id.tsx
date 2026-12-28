import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowLeft, Building2, Check, Loader2, Rocket, X } from "lucide-react";
import { toast } from "sonner";
import { PageHeader, Section } from "@/components/app/PageHeader";
import { StatusBadge } from "@/components/app/StatusBadge";
import { EmptyState } from "@/components/app/EmptyState";
import { Field } from "@/components/app/Field";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useI18n } from "@/lib/i18n";
import { api } from "@/lib/api/client";
import {
  REJECTION_REASONS, paymentBadge, shortId, stateBadge,
  type OnboardingRequestDetail,
} from "@/components/onboarding/shared";

export const Route = createFileRoute("/admin/requests/$id")({ component: RequestDetail });

/**
 * GET /api/v1/admin/onboarding-requests/{id}; approve = POST .../approve
 * (no body; returns tenantId), reject = POST .../reject {requestId, reason,
 * idempotencyKey}. Provisioning progress, refund state and review notes are
 * not exposed by the backend yet (gaps Q-A3/Q-A5) — shown honestly, never
 * simulated.
 */
function RequestDetail() {
  const { id } = Route.useParams();
  const { t, L, dateTime } = useI18n();
  const queryClient = useQueryClient();
  const [approveOpen, setApproveOpen] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [note, setNote] = useState("");
  const [reason, setReason] = useState(REJECTION_REASONS[0]!.en);
  const [custom, setCustom] = useState("");
  const [reasonErr, setReasonErr] = useState("");
  const [tenantId, setTenantId] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ["admin-onboarding-request", id],
    queryFn: () => api<OnboardingRequestDetail>(`/api/v1/admin/onboarding-requests/${encodeURIComponent(id)}`),
    retry: false,
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["admin-onboarding-request", id] });
    void queryClient.invalidateQueries({ queryKey: ["admin-onboarding-requests"] });
    void queryClient.invalidateQueries({ queryKey: ["admin-requests-count"] });
  };

  const approve = useMutation({
    mutationFn: () => api<{ requestId: string; tenantId: string; state: string }>(
      `/api/v1/admin/onboarding-requests/${encodeURIComponent(id)}/approve`, { method: "POST" },
    ),
    onSuccess: (r) => {
      setTenantId(r.tenantId);
      setApproveOpen(false);
      toast.success(t("Request approved — provisioning queued", "تم الاعتماد — التجهيز في قائمة الانتظار"));
      invalidate();
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : t("Approval failed.", "فشل الاعتماد.")),
  });

  const reject = useMutation({
    mutationFn: (r: string) => api<{ requestId: string; state: string }>(
      `/api/v1/admin/onboarding-requests/${encodeURIComponent(id)}/reject`,
      { method: "POST", body: { requestId: id, reason: r, idempotencyKey: crypto.randomUUID() } },
    ),
    onSuccess: () => {
      setRejectOpen(false);
      toast.success(t("Request rejected", "تم رفض الطلب"));
      invalidate();
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : t("Rejection failed.", "فشل الرفض.")),
  });

  if (query.isPending) {
    return <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />{t("Loading request…", "جارٍ تحميل الطلب…")}</p>;
  }
  if (query.isError || !query.data) {
    return (
      <EmptyState icon={AlertTriangle} title={t("Request not found", "الطلب غير موجود")}
        description={query.error instanceof Error ? query.error.message : t("Please try again.", "حاول مجددًا.")}
        action={<Button asChild><Link to="/admin/requests">{t("All requests", "كل الطلبات")}</Link></Button>} />
    );
  }

  const req = query.data;
  const awaitingReview = req.state === "PaidAwaitingReview";
  const approved = req.state === "Approved";
  const rejected = req.state === "Rejected";

  return (
    <>
      <Button asChild variant="ghost" size="sm" className="mb-3 -ms-2"><Link to="/admin/requests"><ArrowLeft className="flip-rtl" />{t("All requests", "كل الطلبات")}</Link></Button>
      <PageHeader
        title={req.cafeName}
        eyebrow={<div className="flex flex-wrap gap-2"><StatusBadge status={stateBadge(req.state)} /><StatusBadge status={paymentBadge(req.state, req.paymentStatus)} /></div>}
        description={t(`Submitted ${dateTime(req.createdAt)} by ${req.ownerFullName}`, `قُدم ${dateTime(req.createdAt)} بواسطة ${req.ownerFullName}`)}
        actions={awaitingReview ? (
          <>
            <Button variant="outline" className="text-destructive hover:bg-danger-soft hover:text-destructive" onClick={() => setRejectOpen(true)}><X />{t("Reject", "رفض")}</Button>
            <Button variant="success" onClick={() => setApproveOpen(true)}><Check />{t("Approve", "اعتماد")}</Button>
          </>
        ) : tenantId ? (
          <Button asChild variant="outline"><Link to="/admin/tenants/$id" params={{ id: tenantId }}><Building2 />{t("Open tenant record", "فتح سجل المستأجر")}</Link></Button>
        ) : null}
      />
      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Section title={t("Business information", "بيانات النشاط")}>
            <dl className="grid gap-4 text-sm sm:grid-cols-2">
              {([
                [t("Owner", "المالك"), req.ownerFullName],
                [t("Email", "البريد"), req.ownerEmail],
                [t("Phone", "الهاتف"), req.ownerPhoneNumber ?? "—"],
                [t("Café slug", "معرّف المقهى"), req.tenantSlug],
                [t("Plan", "الباقة"), `${req.planKey} · v${req.planVersionNumber}`],
                [t("Plan version ID", "معرّف نسخة الباقة"), shortId(req.planVersionId)],
                [t("Submitted", "تاريخ التقديم"), dateTime(req.createdAt)],
                [t("Reviewed", "تاريخ المراجعة"), req.reviewedAt ? dateTime(req.reviewedAt) : "—"],
              ] as [string, string][]).map(([k, v]) => (
                <div key={k}><dt className="text-xs text-muted-foreground">{k}</dt><dd className="mt-0.5 font-semibold">{v}</dd></div>
              ))}
            </dl>
            <p className="mt-4 text-xs text-muted-foreground">{t("City, address, business type and expected branches/tables aren't stored by the backend yet.", "المدينة والعنوان ونوع النشاط وعدد الفروع/الطاولات المتوقع لا تُحفظ في الباك إند بعد.")}</p>
          </Section>
          {approved && (
            <Section title={t("Tenant provisioning", "تجهيز المستأجر")} description={t("Runs only after approval. Retries resume safely without duplicating the environment.", "يعمل فقط بعد الاعتماد. إعادة المحاولة تستكمل بأمان دون تكرار البيئة.")}>
              <div className="flex items-center gap-3">
                <StatusBadge status="running" label={t("Approved", "معتمد")} />
                <p className="flex items-center gap-2 text-sm text-muted-foreground"><Rocket className="size-4" />{t("Provisioning progress isn't exposed by the backend yet — check the tenant record or the provisioning queue.", "تقدم التجهيز غير متاح من الباك إند بعد — تحقق من سجل المستأجر أو قائمة التجهيز.")}</p>
              </div>
              {tenantId && <Button asChild variant="success" className="mt-4"><Link to="/admin/tenants/$id" params={{ id: tenantId }}><Building2 />{t("Open tenant record", "فتح سجل المستأجر")}</Link></Button>}
            </Section>
          )}
        </div>
        <div className="space-y-6">
          <Section title={t("Subscription", "الاشتراك")}>
            <p className="font-bold">{req.planKey} · v{req.planVersionNumber}</p>
            <ul className="mt-4 space-y-2 text-sm">
              <li className="flex items-center justify-between gap-2 rounded-xl bg-muted px-3 py-2">
                <span><span className="font-mono text-xs" dir="ltr">{shortId(req.planVersionId)}</span>
                  <span className="block text-xs text-muted-foreground">{req.paidAt ? `${t("Paid", "دُفع")} ${dateTime(req.paidAt)}` : t("Not paid yet", "لم يُدفع بعد")}{req.paymentStatus ? ` · ${req.paymentStatus}` : ""}</span></span>
                <StatusBadge status={paymentBadge(req.state, req.paymentStatus)} />
              </li>
            </ul>
            {req.state === "AwaitingPayment" || req.state === "PaymentFailed"
              ? <p className="mt-3 text-xs text-muted-foreground">{t("Cannot be reviewed until the subscription is paid.", "لا يمكن المراجعة قبل دفع الاشتراك.")}</p>
              : null}
          </Section>
          {rejected && (
            <Section title={t("Rejection & refund", "الرفض والاسترداد")}>
              <p className="text-sm">{req.rejectionReason ?? "—"}</p>
              <p className="mt-2 text-xs text-muted-foreground">{t("Refund state isn't exposed by the backend yet — handle refunds with the owner directly until it is.", "حالة الاسترداد غير متاحة من الباك إند بعد — تعامل مع الاسترداد مع المالك مباشرة حتى تتوفر.")}</p>
            </Section>
          )}
        </div>
      </div>

      <Dialog open={approveOpen} onOpenChange={setApproveOpen}>
        <DialogContent className="rounded-2xl">
          <DialogHeader className="text-start"><DialogTitle>{t(`Approve ${req.cafeName}?`, `اعتماد ${req.cafeName}؟`)}</DialogTitle><DialogDescription>{t("This creates the tenant registry record and queues provisioning of an isolated database.", "سيتم إنشاء سجل المستأجر ووضع تجهيز قاعدة بيانات مستقلة في قائمة الانتظار.")}</DialogDescription></DialogHeader>
          {/* Approve endpoint accepts no body yet, so this note is not sent (gap Q-A5). */}
          <Field label={t("Internal note (optional)", "ملاحظة داخلية (اختياري)")} hint={t("Notes aren't saved by the backend yet.", "الملاحظات لا تُحفظ في الباك إند بعد.")}><Textarea value={note} onChange={(e) => setNote(e.target.value)} /></Field>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setApproveOpen(false)}>{t("Cancel", "إلغاء")}</Button>
            <Button variant="success" disabled={approve.isPending} onClick={() => approve.mutate()}>
              {approve.isPending ? <Loader2 className="animate-spin" /> : <Check />}{t("Approve", "اعتماد")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={rejectOpen} onOpenChange={setRejectOpen}>
        <DialogContent className="rounded-2xl">
          <DialogHeader className="text-start"><DialogTitle>{t("Reject registration", "رفض التسجيل")}</DialogTitle><DialogDescription>{t("The owner is notified. Refund handling is manual until the backend exposes refund state.", "سيتم إخطار المالك. الاسترداد يدوي حتى يعرض الباك إند حالته.")}</DialogDescription></DialogHeader>
          <RadioGroup value={reason} onValueChange={setReason} className="gap-2">
            {[...REJECTION_REASONS.map((r) => r.en), "__other"].map((r) => (
              <label key={r} className="flex cursor-pointer items-center gap-3 rounded-xl border p-3 text-sm hover:bg-muted"><RadioGroupItem value={r} />{r === "__other" ? t("Other reason", "سبب آخر") : L(REJECTION_REASONS.find((x) => x.en === r))}</label>
            ))}
          </RadioGroup>
          {reason === "__other" && <Field label={t("Reason", "السبب")} error={reasonErr} required><Textarea value={custom} onChange={(e) => { setCustom(e.target.value); setReasonErr(""); }} /></Field>}
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setRejectOpen(false)}>{t("Cancel", "إلغاء")}</Button>
            <Button variant="destructive" disabled={reject.isPending} onClick={() => {
              const r = reason === "__other" ? custom.trim() : reason;
              if (!r) { setReasonErr(t("Please enter a reason.", "من فضلك أدخل السبب.")); return; }
              reject.mutate(r);
            }}>{reject.isPending ? <Loader2 className="animate-spin" /> : null}{t("Reject request", "رفض الطلب")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
