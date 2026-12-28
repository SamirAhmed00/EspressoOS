import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Section } from "@/components/app/PageHeader";
import { useI18n } from "@/lib/i18n";
import { n, qs, tget, tpost, useTMutation, useTQuery } from "./api";
import { useOwnerScope } from "./scope";

interface MissedEntry { userId: string; fullName: string; missCount: number }
interface MuteItem { id: string; orderNumber: number; reason: string; mutedByName: string; expiresAt: string; isActive: boolean }
interface Device { id: string; name: string; status: string; lastSeenAt?: string | null }
interface Unmatched { id: string; deviceName: string; deviceCode: string; occurredAt: string; direction: string }

/** V1 coverage: missed-response summary, guest mutes, attendance devices. */
export function OpsExtras() {
  const { t, num, dateTime } = useI18n();
  const { branches, branchId } = useOwnerScope();
  const branch = branchId ?? branches[0]?.id;
  const [deviceName, setDeviceName] = useState("");
  const missedQ = useTQuery<{ items: MissedEntry[] }>(
    ["owner", "missed-summary", branch],
    tget(`/orders/missed-summary${qs({ BranchId: branch, Page: 1, PageSize: 20 })}`),
    { enabled: !!branch },
  );
  const mutesQ = useTQuery<{ items: MuteItem[] }>(
    ["owner", "guest-mutes", branch],
    tget(`/guest-mutes${qs({ BranchId: branch, Active: true, Page: 1, PageSize: 20 })}`),
    { enabled: !!branch },
  );
  const devicesQ = useTQuery<Device[]>(
    ["owner", "attendance-devices", branch],
    tget(`/attendance/devices${qs({ branchId: branch })}`),
    { enabled: !!branch },
  );
  const unmatchedQ = useTQuery<Unmatched[]>(
    ["owner", "attendance-unmatched", branch],
    tget(`/attendance/unmatched${qs({ branchId: branch })}`),
    { enabled: !!branch },
  );
  const invalidate = [["owner", "guest-mutes"], ["owner", "attendance-devices"], ["owner", "attendance-unmatched"]];
  const lift = useTMutation((id: string) => tpost(`/guest-mutes/${id}/lift`), { invalidate, success: t("Mute lifted", "تم رفع الحظر") });
  const createDevice = useTMutation(
    () => tpost("/attendance/devices", { branchId: branch, name: deviceName.trim() }),
    { invalidate, success: t("Attendance device added", "تمت إضافة جهاز الحضور") },
  );
  const revoke = useTMutation(
    (id: string) => tpost(`/attendance/devices/${id}/revoke`, { branchId: branch }),
    { invalidate, success: t("Device revoked", "تم إلغاء الجهاز") },
  );
  const reprocess = useTMutation(
    () => tpost("/attendance/unmatched/reprocess", { branchId: branch }),
    { invalidate, success: t("Unmatched events reprocessed", "تمت إعادة معالجة الأحداث غير المطابقة") },
  );
  if (!branch) return null;
  const missed = missedQ.data?.items ?? [];
  const mutes = mutesQ.data?.items ?? [];
  const devices = devicesQ.data ?? [];
  const unmatched = unmatchedQ.data ?? [];
  return (
    <div className="mt-8 grid gap-6 lg:grid-cols-2">
      <Section title={t("Missed order responses", "طلبات فات وقت الرد عليها")} description={t("Staff who missed the response window, by count.", "الموظفون اللي فاتهم وقت الرد على الطلبات، بالعدد.")}>
        {missed.length === 0
          ? <p className="text-sm text-muted-foreground">{t("No missed responses. 🎉", "مفيش ردود فائتة. 🎉")}</p>
          : <ul className="divide-y">{missed.map((m) => (
              <li key={m.userId} className="flex items-center justify-between py-2 text-sm">
                <span className="font-semibold">{m.fullName}</span>
                <span className="num rounded-full bg-warning-soft px-2.5 py-0.5 font-bold">{num(n(m.missCount))}</span>
              </li>))}</ul>}
      </Section>
      <Section title={t("Muted guests", "ضيوف محظورون مؤقتًا")} description={t("Guest devices currently muted at this branch.", "أجهزة ضيوف محظورة حاليًا في الفرع ده.")}>
        {mutes.length === 0
          ? <p className="text-sm text-muted-foreground">{t("No active mutes.", "مفيش حظر نشط.")}</p>
          : <ul className="divide-y">{mutes.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                <span className="font-semibold">{t("Order", "طلب")} #{num(n(m.orderNumber))}</span>
                <span className="text-muted-foreground">{m.reason} · {m.mutedByName} · {t("until", "حتى")} {dateTime(m.expiresAt)}</span>
                <Button size="sm" variant="outline" className="ms-auto" disabled={lift.isPending} onClick={() => lift.mutate(m.id)}>{t("Lift", "رفع الحظر")}</Button>
              </li>))}</ul>}
      </Section>
      <Section title={t("Attendance devices", "أجهزة الحضور")} description={t("Fingerprint/face devices feeding attendance events.", "أجهزة البصمة والوجه اللي بتبعت أحداث الحضور.")}>
        {devices.length === 0
          ? <p className="text-sm text-muted-foreground">{t("No devices yet.", "لسه مفيش أجهزة.")}</p>
          : <ul className="divide-y">{devices.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                <span className="font-semibold">{d.name}</span>
                <span className="text-muted-foreground">{d.status}{d.lastSeenAt ? ` · ${dateTime(d.lastSeenAt)}` : ""}</span>
                <Button size="sm" variant="ghost" className="ms-auto text-destructive" disabled={revoke.isPending} onClick={() => revoke.mutate(d.id)}>{t("Revoke", "إلغاء")}</Button>
              </li>))}</ul>}
        <div className="mt-3 flex gap-2">
          <Input value={deviceName} onChange={(e) => setDeviceName(e.target.value)} placeholder={t("Device name", "اسم الجهاز")} className="h-9 flex-1" aria-label={t("Device name", "اسم الجهاز")} />
          <Button size="sm" className="h-9" disabled={!deviceName.trim() || createDevice.isPending}
            onClick={() => createDevice.mutate(undefined, { onSuccess: () => setDeviceName("") })}>{t("Add device", "إضافة جهاز")}</Button>
        </div>
        {unmatched.length > 0 && (
          <div className="mt-4 rounded-xl bg-warning-soft p-3 text-sm">
            <p className="font-semibold">{num(unmatched.length)} {t("unmatched attendance events", "حدث حضور غير مطابق")}</p>
            <ul className="mt-1 space-y-1 text-muted-foreground">{unmatched.slice(0, 5).map((u) => (
              <li key={u.id}>{u.deviceName} · <span dir="ltr">{u.deviceCode}</span> · {u.direction} · {dateTime(u.occurredAt)}</li>))}</ul>
            <Button size="sm" variant="outline" className="mt-2" disabled={reprocess.isPending} onClick={() => reprocess.mutate(undefined)}>{t("Reprocess", "إعادة المعالجة")}</Button>
          </div>
        )}
      </Section>
    </div>
  );
}
