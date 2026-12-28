import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Camera, LogIn, LogOut, QrCode as QrIcon, ScanLine } from "lucide-react";
import { toast } from "sonner";
import { PageHeader, Section } from "@/components/app/PageHeader";
import { Field } from "@/components/app/Field";
import { StatusBadge } from "@/components/app/StatusBadge";
import { QrCode } from "@/components/app/QrCard";
import { useStaffScope } from "@/components/staff/scope";
import { staffApi, isToday, useInvalidateStaff } from "@/components/staff/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/staff/attendance")({
  validateSearch: (s: Record<string, unknown>): { b?: string; t?: string } => ({ b: typeof s.b === "string" ? s.b : undefined, t: typeof s.t === "string" ? s.t : undefined }),
  component: Attendance,
});

function Attendance() {
  const { t, time, date } = useI18n();
  const search = Route.useSearch();
  const { me, branch, branches } = useStaffScope();
  const invalidate = useInvalidateStaff();
  const [code, setCode] = useState(search.t ?? "");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [qr, setQr] = useState<{ token: string; validTo: string; branchId: string } | null>(null);
  const targetBranch = branches.find((b) => b.id === search.b) ?? branch;

  const historyQ = useQuery({
    queryKey: ["staff", "attendance", targetBranch?.id, me?.userId], enabled: !!targetBranch && !!me,
    queryFn: () => staffApi.attendance(targetBranch!.id, me!.userId),
  });
  const settingsQ = useQuery({ queryKey: ["staff", "attendance-settings"], queryFn: staffApi.attendanceSettings, staleTime: 60_000 });
  const history = [...(historyQ.data?.items ?? [])].sort((a, b) => b.checkInAt.localeCompare(a.checkInAt)).slice(0, 10);
  const open = history.find((a) => isToday(a.checkInAt) && !a.checkOutAt);

  if (!me || !targetBranch) return <p className="text-sm text-muted-foreground">{t("Loading…", "جارٍ التحميل…")}</p>;

  const act = async (tok: string) => {
    if (!tok.trim()) { setErr(t("Enter the code shown under the QR.", "أدخل الكود الظاهر تحت QR.")); return; }
    setBusy(true);
    try {
      const r = await staffApi.attendanceScan(tok.trim());
      setErr(""); setCode("");
      invalidate();
      toast.success(open ? t("Checked out — see you next shift", "تم تسجيل الانصراف") : t("Checked in — have a great shift!", "تم تسجيل الحضور — وردية موفقة!"));
      void r;
    } catch (e) {
      const msg = e instanceof Error ? e.message : t("Something went wrong", "حدث خطأ");
      setErr(msg); toast.error(msg);
    } finally { setBusy(false); }
  };
  const generateQr = async () => {
    setBusy(true);
    try {
      const r = await staffApi.attendanceQr(targetBranch.id);
      setQr({ token: r.token, validTo: r.validTo, branchId: r.branchId });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("Something went wrong", "حدث خطأ"));
    } finally { setBusy(false); }
  };
  const qrUrl = qr ? `${window.location.origin}/staff/attendance?b=${qr.branchId}&t=${encodeURIComponent(qr.token)}` : "";

  return (
    <>
      <PageHeader title={t("Attendance", "الحضور")} description={`${me.fullName} · ${targetBranch.name}`} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Section>
          <div className="text-center">
            <StatusBadge status={open ? "checked_in" : "absent"} />
            <p className="mt-3 text-2xl font-bold">{open ? t(`On shift since ${time(open.checkInAt)}`, `في الوردية منذ ${time(open.checkInAt)}`) : t("You're not checked in", "لم تسجل حضورك بعد")}</p>
            <p className="mt-1 text-sm text-muted-foreground">{t("Scan the attendance QR at your branch entrance.", "امسح QR الحضور عند مدخل الفرع.")}</p>
            <div className={cn("relative mx-auto mt-6 grid aspect-square w-56 place-items-center overflow-hidden rounded-3xl border-2 border-dashed bg-tint")}>
              <ScanLine className="size-14 text-secondary" />
            </div>
            <Button size="lg" className="mt-6 w-full sm:w-auto" disabled={busy} onClick={() => code.trim() ? void act(code) : document.getElementById("attendance-code")?.focus()}>
              {open ? <LogOut /> : <LogIn />}{busy ? t("Sending…", "جارٍ الإرسال…") : open ? t("Scan to check out", "امسح للانصراف") : t("Scan to check in", "امسح للحضور")}
            </Button>
            <p className="mt-2 text-[11px] text-muted-foreground">{t("Point your phone camera at the branch QR — it opens this page with the code filled in.", "وجّه كاميرا الهاتف إلى QR الفرع — سيفتح هذه الصفحة والكود مكتوب.")}</p>
          </div>
          <div className="mt-6 border-t pt-5">
            <Field label={t("Or enter the code shown under the QR", "أو أدخل الكود الظاهر تحت QR")} error={err}>
              <div className="flex gap-2"><Input id="attendance-code" dir="ltr" className="font-mono" value={code} onChange={(e) => { setCode(e.target.value); setErr(""); }} placeholder="ATT-XXXXXX" /><Button variant="outline" disabled={!code.trim() || busy} onClick={() => void act(code)}>{open ? t("Check out", "انصراف") : t("Check in", "حضور")}</Button></div>
            </Field>
          </div>
        </Section>
        <div className="space-y-6">
          <Section title={t("My recent shifts", "آخر وردياتي")}>
            <ul className="divide-y text-sm">
              {history.map((a) => <li key={a.id} className="flex items-center gap-3 py-2.5"><span className="flex-1">{date(a.checkInAt)}</span><span className="num">{time(a.checkInAt)} → {a.checkOutAt ? time(a.checkOutAt) : "…"}</span>{!a.checkOutAt && <StatusBadge status="checked_in" />}</li>)}
              {!history.length && <p className="text-muted-foreground">{historyQ.isLoading ? t("Loading…", "جارٍ التحميل…") : t("No shifts yet.", "لا توجد ورديات بعد.")}</p>}
            </ul>
          </Section>
          <Section title={t("Branch attendance QR", "QR حضور الفرع")} description={settingsQ.data ? t(`Mode: ${settingsQ.data.mode}`, `الوضع: ${settingsQ.data.mode}`) : undefined}>
            {qr ? (
              <div className="text-center">
                <div className="flex justify-center"><QrCode value={qrUrl} size={190} /></div>
                <p className="mt-3 break-all font-mono text-xs text-muted-foreground" dir="ltr">{qr.token}</p>
                <p className="mt-1 text-xs text-muted-foreground">{t("Valid until", "صالح حتى")} {time(qr.validTo)}</p>
                <Button variant="outline" size="sm" className="mt-3" disabled={busy} onClick={() => void generateQr()}><QrIcon />{t("Regenerate", "إعادة إنشاء")}</Button>
              </div>
            ) : (
              <div className="text-center">
                <Camera className="mx-auto size-8 text-secondary" />
                <p className="mt-2 text-sm text-muted-foreground">{t("Display this QR at the branch entrance for staff to scan.", "اعرض هذا الـQR عند مدخل الفرع ليمسحه الموظفون.")}</p>
                <Button className="mt-3" disabled={busy} onClick={() => void generateQr()}><QrIcon />{t("Show branch QR", "عرض QR الفرع")}</Button>
              </div>
            )}
          </Section>
        </div>
      </div>
    </>
  );
}
