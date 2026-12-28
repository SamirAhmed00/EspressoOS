import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";
import {
  KeyRound,
  Pencil,
  Plus,
  QrCode as QrIcon,
  ShieldCheck,
  Trash2,
  UserRound,
  Users,
} from "lucide-react";
import { PageHeader, Section } from "@/components/app/PageHeader";
import { Field } from "@/components/app/Field";
import { StatusBadge } from "@/components/app/StatusBadge";
import { EmptyState } from "@/components/app/EmptyState";
import { SearchInput } from "@/components/app/SearchInput";
import { QrCode } from "@/components/app/QrCard";
import { QueryState } from "@/components/owner/QueryState";
import { useOwnerScope, ymd, DAY } from "@/components/owner/scope";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useI18n } from "@/lib/i18n";
import { tapi } from "@/lib/api/client";
import { listAll, tget, tpost, tput, useTMutation, useTQuery } from "@/components/owner/api";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/owner/staff")({ component: StaffPage });

interface StaffRow {
  id: string;
  fullName: string;
  email: string;
  phoneNumber?: string | null;
  branchId: string;
  branchName: string;
  isActive: boolean;
  concurrencyToken: string;
}
interface RoleRow {
  id: string;
  name: string;
  permissionCodes: string[];
  concurrencyToken: string;
}

function StaffPage() {
  const { t } = useI18n();
  const { branches, branchId } = useOwnerScope();
  const [q, setQ] = useState("");
  const [edit, setEdit] = useState<{ s: Partial<StaffRow>; isNew: boolean } | null>(null);
  const staffQ = useTQuery<StaffRow[]>(["owner", "staff", branchId ?? "all"], () =>
    listAll<StaffRow>("/staff", branchId ? { BranchId: branchId } : {}),
  );
  const staff = (staffQ.data ?? []).filter(
    (s) => !q || `${s.fullName} ${s.email}`.toLowerCase().includes(q.toLowerCase()),
  );
  return (
    <>
      <PageHeader
        title={t("Staff & attendance", "الفريق والحضور")}
        description={t(
          "Roles control what each person sees in the staff workspace.",
          "الأدوار تحدد ما يراه كل موظف في مساحة العمل.",
        )}
        actions={
          <Button
            onClick={() =>
              setEdit({
                s: {
                  fullName: "",
                  email: "",
                  phoneNumber: "",
                  branchId: branchId ?? branches[0]?.id ?? "",
                  isActive: true,
                },
                isNew: true,
              })
            }
            disabled={!branches.length}
          >
            <Plus />
            {t("Add staff", "إضافة موظف")}
          </Button>
        }
      />
      <Tabs defaultValue="team">
        <TabsList className="mb-4">
          <TabsTrigger value="team">
            <Users className="size-4" />
            {t("Team", "الفريق")}
          </TabsTrigger>
          <TabsTrigger value="roles">
            <ShieldCheck className="size-4" />
            {t("Roles & permissions", "الأدوار والصلاحيات")}
          </TabsTrigger>
          <TabsTrigger value="attendance">
            <QrIcon className="size-4" />
            {t("Attendance", "الحضور")}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="team">
          <SearchInput
            value={q}
            onChange={setQ}
            placeholder={t("Search staff…", "ابحث عن موظف…")}
            className="mb-4 sm:max-w-xs"
          />
          <QueryState
            isLoading={staffQ.isLoading}
            error={staffQ.error}
            refetch={() => void staffQ.refetch()}
          >
            {staff.length === 0 ? (
              <EmptyState icon={Users} title={t("No staff found", "لا يوجد موظفون")} />
            ) : (
              <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3">
                {staff.map((s, i) => (
                  <li
                    key={s.id}
                    className={cn(
                      "row-in surface-card flex items-start gap-3 p-4",
                      !s.isActive && "opacity-70",
                    )}
                    style={{ animationDelay: `${i * 30}ms` }}
                  >
                    <span className="grid size-11 shrink-0 place-items-center rounded-full bg-chip font-bold text-primary">
                      {s.fullName
                        .split(" ")
                        .map((x) => x[0])
                        .slice(0, 2)
                        .join("")}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-bold">{s.fullName}</p>
                      <p className="truncate text-start text-xs text-muted-foreground">
                        <span dir="ltr">{s.email}</span>
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        <Badge variant="outline">{s.branchName}</Badge>
                        {!s.isActive && <StatusBadge status="inactive" />}
                      </div>
                    </div>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      onClick={() => setEdit({ s, isNew: false })}
                      aria-label={t("Edit", "تعديل")}
                    >
                      <Pencil />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </QueryState>
        </TabsContent>
        <TabsContent value="roles">
          <RolesPanel />
        </TabsContent>
        <TabsContent value="attendance">
          <Attendance />
        </TabsContent>
      </Tabs>
      <StaffSheet edit={edit} onClose={() => setEdit(null)} />
    </>
  );
}

function RolesPanel() {
  const { t } = useI18n();
  const rolesQ = useTQuery<RoleRow[]>(["owner", "roles"], tget("/roles"));
  const presetsQ = useTQuery<{ name: string; permissionCodes: string[] }[]>(
    ["owner", "role-presets"],
    tget("/role-presets"),
  );
  const permsQ = useTQuery<string[]>(["owner", "permissions"], tget("/permissions"));
  const [edit, setEdit] = useState<{ r: Partial<RoleRow>; isNew: boolean } | null>(null);
  // Deletion is disabled (no DELETE calls) and the backend has no role
  // deactivate endpoint, so the button explains instead of deleting.
  const remove = {
    isPending: false,
    mutate: (_r: RoleRow) =>
      toast.info(
        t(
          "Roles can't be deleted yet — edit the role to change its permissions.",
          "لا يمكن حذف الأدوار بعد — عدّل الدور لتغيير صلاحياته.",
        ),
      ),
  };
  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <Section
        title={t("Roles", "الأدوار")}
        description={t(
          "Assign roles to staff from the staff editor.",
          "عيّن الأدوار للموظفين من محرر الموظف.",
        )}
        actions={
          <Button
            size="sm"
            onClick={() => setEdit({ r: { name: "", permissionCodes: [] }, isNew: true })}
          >
            <Plus />
            {t("New role", "دور جديد")}
          </Button>
        }
      >
        <QueryState
          isLoading={rolesQ.isLoading}
          error={rolesQ.error}
          refetch={() => void rolesQ.refetch()}
          rows={2}
        >
          {(rolesQ.data?.length ?? 0) === 0 ? (
            <EmptyState icon={ShieldCheck} title={t("No roles yet", "لا توجد أدوار بعد")} />
          ) : (
            <ul className="divide-y divide-border">
              {rolesQ.data!.map((r) => (
                <li key={r.id} className="flex items-start gap-3 py-3 text-sm">
                  <div className="min-w-0 flex-1">
                    <p className="font-bold">{r.name}</p>
                    <p className="mt-1 flex flex-wrap gap-1">
                      {r.permissionCodes.map((p) => (
                        <Badge key={p} variant="muted">
                          {p}
                        </Badge>
                      ))}
                    </p>
                  </div>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    onClick={() => setEdit({ r, isNew: false })}
                    aria-label={t("Edit", "تعديل")}
                  >
                    <Pencil />
                  </Button>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    className="text-destructive"
                    disabled={remove.isPending}
                    onClick={() => remove.mutate(r)}
                    aria-label={t("Delete", "حذف")}
                  >
                    <Trash2 />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </QueryState>
      </Section>
      <Section
        title={t("Role presets", "قوالب الأدوار")}
        description={t("Starting points provided by the backend.", "نقاط بداية يوفرها الباك إند.")}
      >
        <QueryState isLoading={presetsQ.isLoading} error={presetsQ.error} rows={2}>
          <ul className="space-y-3">
            {(presetsQ.data ?? []).map((p) => (
              <li key={p.name} className="rounded-xl border p-3 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-bold">{p.name}</p>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setEdit({
                        r: { name: p.name, permissionCodes: [...p.permissionCodes] },
                        isNew: true,
                      })
                    }
                  >
                    {t("Use preset", "استخدم القالب")}
                  </Button>
                </div>
                <p className="mt-1 flex flex-wrap gap-1">
                  {p.permissionCodes.map((c) => (
                    <Badge key={c} variant="muted">
                      {c}
                    </Badge>
                  ))}
                </p>
              </li>
            ))}
          </ul>
        </QueryState>
      </Section>
      <RoleDialog edit={edit} permissions={permsQ.data ?? []} onClose={() => setEdit(null)} />
    </div>
  );
}

function RoleDialog({
  edit,
  permissions,
  onClose,
}: {
  edit: { r: Partial<RoleRow>; isNew: boolean } | null;
  permissions: string[];
  onClose: () => void;
}) {
  const { t } = useI18n();
  const [name, setName] = useState("");
  const [codes, setCodes] = useState<string[]>([]);
  useEffect(() => {
    if (edit) {
      setName(edit.r.name ?? "");
      setCodes(edit.r.permissionCodes ?? []);
    }
  }, [edit]);
  const save = useTMutation(
    () =>
      edit?.isNew
        ? tpost("/roles", { name: name.trim(), permissionCodes: codes })
        : tput(`/roles/${edit!.r.id}`, {
            name: name.trim(),
            permissionCodes: codes,
            concurrencyToken: edit!.r.concurrencyToken,
          }),
    { invalidate: [["owner", "roles"]], success: t("Role saved", "تم حفظ الدور") },
  );
  return (
    <Dialog open={!!edit} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto rounded-2xl">
        <DialogHeader className="text-start">
          <DialogTitle>
            {edit?.isNew ? t("New role", "دور جديد") : t("Edit role", "تعديل الدور")}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <Field label={t("Role name", "اسم الدور")} required>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <div>
            <p className="mb-2 text-sm font-semibold">{t("Permissions", "الصلاحيات")}</p>
            <div className="grid max-h-72 gap-1.5 overflow-y-auto">
              {permissions.map((code) => (
                <label
                  key={code}
                  className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-muted"
                >
                  <Checkbox
                    checked={codes.includes(code)}
                    onCheckedChange={(v) =>
                      setCodes(v ? [...codes, code] : codes.filter((x) => x !== code))
                    }
                  />
                  <span dir="ltr">{code}</span>
                </label>
              ))}
              {permissions.length === 0 && <p className="text-sm text-muted-foreground">—</p>}
            </div>
          </div>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose}>
            {t("Cancel", "إلغاء")}
          </Button>
          <Button
            disabled={!name.trim() || save.isPending}
            onClick={() => save.mutate(undefined, { onSuccess: onClose })}
          >
            {t("Save", "حفظ")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface AttendanceRow {
  id: string;
  staffId: string;
  staffName: string;
  branchName: string;
  checkInAt: string;
  checkOutAt?: string | null;
  source: string;
}

function Attendance() {
  const { t, time, date, dateTime } = useI18n();
  const { branches, branchId } = useOwnerScope();
  const [br, setBr] = useState("");
  const b = branchId ?? (branches.some((x) => x.id === br) ? br : (branches[0]?.id ?? ""));
  const [who, setWho] = useState("all");
  const [qr, setQr] = useState<{ token: string; validFrom: string; validTo: string } | null>(null);
  const staffQ = useTQuery<StaffRow[]>(
    ["owner", "staff", b],
    () => listAll<StaffRow>("/staff", { BranchId: b }),
    { enabled: !!b },
  );
  const rowsQ = useTQuery<AttendanceRow[]>(
    ["owner", "attendance", b, who],
    () =>
      listAll<AttendanceRow>("/attendance", {
        BranchId: b,
        From: ymd(Date.now() - 14 * DAY),
        To: ymd(Date.now()),
        ...(who !== "all" ? { StaffId: who } : {}),
      }),
    { enabled: !!b },
  );
  const makeQr = useTMutation(
    () =>
      tpost<{ token: string; validFrom: string; validTo: string }>(`/attendance/branches/${b}/qr`),
    { success: t("Attendance QR issued", "تم إصدار QR الحضور") },
  );
  const rows = (rowsQ.data ?? []).slice().sort((x, y) => y.checkInAt.localeCompare(x.checkInAt));
  const hours = (a: AttendanceRow) =>
    a.checkOutAt
      ? ((new Date(a.checkOutAt).getTime() - new Date(a.checkInAt).getTime()) / 3600000).toFixed(1)
      : null;
  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[340px_minmax(0,1fr)]">
      <Section
        title={t("Branch attendance QR", "QR حضور الفرع")}
        description={t("Issue a QR session for staff to scan.", "أصدر جلسة QR ليمسحها الموظفون.")}
      >
        {!branchId && (
          <Select
            value={b}
            onValueChange={(v) => {
              setBr(v);
              setQr(null);
            }}
          >
            <SelectTrigger className="mb-4">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {branches.map((x) => (
                <SelectItem key={x.id} value={x.id}>
                  {x.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <div className="flex flex-col items-center gap-3 rounded-2xl bg-cream-gradient p-5">
          {qr ? (
            <>
              <QrCode value={qr.token} size={170} />
              <code
                className="break-all text-center font-mono text-xs font-bold tracking-widest"
                dir="ltr"
              >
                {qr.token}
              </code>
              <p className="num text-center text-xs text-muted-foreground">
                {dateTime(qr.validFrom)} – {dateTime(qr.validTo)}
              </p>
            </>
          ) : (
            <QrIcon className="size-16 text-secondary" />
          )}
          <p className="text-center text-xs text-muted-foreground">
            {t(
              "Display at the staff entrance. Staff scan it from their workspace to check in or out.",
              "اعرضه عند مدخل الموظفين. يمسحه الموظف من مساحة عمله لتسجيل الحضور أو الانصراف.",
            )}
          </p>
          <Button
            disabled={!b || makeQr.isPending}
            onClick={() => makeQr.mutate(undefined, { onSuccess: setQr })}
          >
            {qr
              ? t("Issue a new QR", "إصدار QR جديد")
              : t("Issue attendance QR", "إصدار QR الحضور")}
          </Button>
        </div>
      </Section>
      <Section
        title={t("Attendance history", "سجل الحضور")}
        description={t("Last 14 days", "آخر 14 يومًا")}
        actions={
          <Select value={who} onValueChange={setWho}>
            <SelectTrigger className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("All staff", "كل الموظفين")}</SelectItem>
              {(staffQ.data ?? []).map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.fullName}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      >
        <QueryState
          isLoading={rowsQ.isLoading}
          error={rowsQ.error}
          refetch={() => void rowsQ.refetch()}
          rows={2}
        >
          {rows.length === 0 ? (
            <EmptyState icon={UserRound} title={t("No attendance records", "لا توجد سجلات حضور")} />
          ) : (
            <div className="max-h-[480px] overflow-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-card text-xs text-muted-foreground">
                  <tr>
                    <th className="p-2 text-start">{t("Staff", "الموظف")}</th>
                    <th className="p-2 text-start">{t("Date", "التاريخ")}</th>
                    <th className="p-2 text-start">{t("In", "حضور")}</th>
                    <th className="p-2 text-start">{t("Out", "انصراف")}</th>
                    <th className="p-2 text-start">{t("Hours", "ساعات")}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((a) => (
                    <tr key={a.id} className="border-t">
                      <td className="p-2 font-medium">{a.staffName}</td>
                      <td className="p-2 text-muted-foreground">{date(a.checkInAt)}</td>
                      <td className="num p-2">{time(a.checkInAt)}</td>
                      <td className="num p-2">
                        {a.checkOutAt ? time(a.checkOutAt) : <StatusBadge status="checked_in" />}
                      </td>
                      <td className="num p-2">{hours(a) ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </QueryState>
      </Section>
    </div>
  );
}

function StaffSheet({
  edit,
  onClose,
}: {
  edit: { s: Partial<StaffRow>; isNew: boolean } | null;
  onClose: () => void;
}) {
  const { t, dir } = useI18n();
  const { branches } = useOwnerScope();
  const [s, setS] = useState<Partial<StaffRow> | null>(null);
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [err, setErr] = useState<Record<string, string>>({});
  const [roleIds, setRoleIds] = useState<string[]>([]);
  const [stationIds, setStationIds] = useState<string[]>([]);
  const rolesQ = useTQuery<RoleRow[]>(["owner", "roles"], tget("/roles"), {
    enabled: !!edit && !edit.isNew,
  });
  const permsQ = useTQuery<string[]>(["owner", "permissions"], tget("/permissions"), {
    enabled: !!edit && !edit.isNew,
  });
  const effectiveQ = useTQuery<string[]>(
    ["owner", "staff-permissions", edit?.s.id],
    tget(`/staff/${edit?.s.id}/effective-permissions`),
    { enabled: !!edit && !edit.isNew && !!edit.s.id },
  );
  const [directPerms, setDirectPerms] = useState<string[] | null>(null);
  const stationsQ = useTQuery<{ id: string; name: string }[]>(
    ["owner", "stations", s?.branchId],
    () => listAll(`/branches/${s!.branchId}/stations`),
    { enabled: !!edit && !edit.isNew && !!s?.branchId },
  );

  useEffect(() => {
    if (edit) {
      setS(edit.s);
      setErr({});
      setPassword("");
      setNewPassword("");
      setRoleIds([]);
      setStationIds([]);
      setDirectPerms(null);
    }
  }, [edit]);

  const invalidate = [["owner", "staff"]];
  const save = useTMutation(
    () =>
      edit?.isNew
        ? tpost("/staff", {
            fullName: s!.fullName?.trim(),
            email: s!.email?.trim(),
            phoneNumber: s!.phoneNumber || null,
            branchId: s!.branchId,
            password,
          })
        : tput(`/staff/${s!.id}`, {
            fullName: s!.fullName?.trim(),
            phoneNumber: s!.phoneNumber || null,
            branchId: s!.branchId,
            concurrencyToken: s!.concurrencyToken,
          }),
    {
      invalidate,
      success: edit?.isNew
        ? t(
            "Staff added — they can sign in with their email and the password you set",
            "تمت الإضافة — يمكنه الدخول ببريده وكلمة المرور التي حددتها",
          )
        : t("Staff saved", "تم الحفظ"),
    },
  );
  const lifecycle = useTMutation(
    (action: "deactivate" | "reactivate") => tpost(`/staff/${s!.id}/${action}`),
    { invalidate, success: t("Staff updated", "تم تحديث الموظف") },
  );
  const resetPassword = useTMutation(
    () => tpost(`/staff/${s!.id}/reset-password`, { newPassword }),
    { success: t("Password reset", "تمت إعادة تعيين كلمة المرور") },
  );
  const saveRoles = useTMutation(
    () => tapi(`/staff/${s!.id}/roles`, { method: "PUT", body: { roleIds } }),
    {
      invalidate: [["owner", "staff-permissions", s?.id]],
      success: t("Roles saved", "تم حفظ الأدوار"),
    },
  );
  const savePerms = useTMutation(
    () =>
      tapi(`/staff/${s!.id}/permissions`, {
        method: "PUT",
        body: { permissionCodes: directPerms ?? [] },
      }),
    {
      invalidate: [["owner", "staff-permissions", s?.id]],
      success: t("Permissions saved", "تم حفظ الصلاحيات"),
    },
  );
  const saveStations = useTMutation(
    () => tapi(`/staff/${s!.id}/stations`, { method: "PUT", body: { stationIds } }),
    { success: t("Stations saved", "تم حفظ المحطات") },
  );

  const onSave = () => {
    if (!s) return;
    const e: Record<string, string> = {};
    if ((s.fullName?.trim().length ?? 0) < 2)
      e.name = t("Enter the staff member's name.", "أدخل اسم الموظف.");
    if (edit?.isNew && !/^\S+@\S+\.\S+$/.test(s.email ?? ""))
      e.email = t("Enter a valid email.", "أدخل بريدًا صحيحًا.");
    if (edit?.isNew && password.length < 6)
      e.password = t(
        "Set an initial password (at least 6 characters).",
        "حدد كلمة مرور أولية (6 أحرف على الأقل).",
      );
    if (!s.branchId) e.branch = t("Assign a branch.", "عيّن فرعًا.");
    setErr(e);
    if (Object.keys(e).length) return;
    save.mutate(undefined, { onSuccess: onClose });
  };

  return (
    <Sheet open={!!edit} onOpenChange={(o) => !o && onClose()}>
      <SheetContent
        side={dir === "rtl" ? "left" : "right"}
        className="flex w-full flex-col gap-0 p-0 sm:max-w-lg"
      >
        <SheetHeader className="border-b px-6 py-4 text-start">
          <SheetTitle>
            {edit?.isNew
              ? t("Add staff member", "إضافة موظف")
              : t("Edit staff member", "تعديل موظف")}
          </SheetTitle>
        </SheetHeader>
        {s && (
          <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
            <Field label={t("Full name", "الاسم الكامل")} required error={err.name}>
              <Input
                value={s.fullName ?? ""}
                onChange={(e) => setS({ ...s, fullName: e.target.value })}
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t("Email (sign-in)", "البريد (للدخول)")} required error={err.email}>
                <Input
                  dir="ltr"
                  type="email"
                  value={s.email ?? ""}
                  disabled={!edit?.isNew}
                  onChange={(e) => setS({ ...s, email: e.target.value })}
                />
              </Field>
              <Field label={t("Phone", "الهاتف")}>
                <Input
                  dir="ltr"
                  value={s.phoneNumber ?? ""}
                  onChange={(e) => setS({ ...s, phoneNumber: e.target.value })}
                />
              </Field>
            </div>
            {edit?.isNew && (
              <Field
                label={t("Initial password", "كلمة المرور الأولية")}
                required
                error={err.password}
                hint={t(
                  "Share it with the staff member; they sign in with email + café slug.",
                  "شاركها مع الموظف؛ يدخل بالبريد + معرف المقهى.",
                )}
              >
                <Input
                  dir="ltr"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="new-password"
                />
              </Field>
            )}
            <Field label={t("Branch", "الفرع")} required error={err.branch}>
              <Select value={s.branchId ?? ""} onValueChange={(v) => setS({ ...s, branchId: v })}>
                <SelectTrigger>
                  <SelectValue placeholder={t("Choose…", "اختر…")} />
                </SelectTrigger>
                <SelectContent>
                  {branches.map((b) => (
                    <SelectItem key={b.id} value={b.id}>
                      {b.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            {!edit?.isNew && (
              <>
                <label className="flex items-center justify-between rounded-xl border p-3">
                  <span className="text-sm">{t("Active — can sign in", "نشط — يمكنه الدخول")}</span>
                  <Switch
                    checked={!!s.isActive}
                    disabled={lifecycle.isPending}
                    onCheckedChange={(v) => {
                      setS({ ...s, isActive: v });
                      lifecycle.mutate(v ? "reactivate" : "deactivate");
                    }}
                  />
                </label>
                <div className="rounded-xl border p-3">
                  <p className="mb-2 flex items-center gap-2 text-sm font-semibold">
                    <KeyRound className="size-4" />
                    {t("Reset password", "إعادة تعيين كلمة المرور")}
                  </p>
                  <div className="flex gap-2">
                    <Input
                      dir="ltr"
                      type="password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder={t("New password", "كلمة المرور الجديدة")}
                      autoComplete="new-password"
                    />
                    <Button
                      variant="outline"
                      disabled={newPassword.length < 6 || resetPassword.isPending}
                      onClick={() =>
                        resetPassword.mutate(undefined, { onSuccess: () => setNewPassword("") })
                      }
                    >
                      {t("Reset", "إعادة تعيين")}
                    </Button>
                  </div>
                </div>
                <div>
                  <p className="mb-1 text-sm font-semibold">{t("Roles", "الأدوار")}</p>
                  <p className="mb-2 text-xs text-muted-foreground">
                    {t(
                      "Saving replaces the staff member's roles (current roles aren't exposed by the backend).",
                      "الحفظ يستبدل أدوار الموظف (الأدوار الحالية غير متاحة من الباك إند).",
                    )}
                  </p>
                  <div className="grid gap-1.5">
                    {(rolesQ.data ?? []).map((r) => (
                      <label
                        key={r.id}
                        className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-muted"
                      >
                        <Checkbox
                          checked={roleIds.includes(r.id)}
                          onCheckedChange={(v) =>
                            setRoleIds(v ? [...roleIds, r.id] : roleIds.filter((x) => x !== r.id))
                          }
                        />
                        {r.name}
                      </label>
                    ))}
                    {(rolesQ.data?.length ?? 0) === 0 && (
                      <p className="text-sm text-muted-foreground">
                        {t(
                          "No roles yet — create them in the Roles tab.",
                          "لا توجد أدوار بعد — أنشئها من تبويب الأدوار.",
                        )}
                      </p>
                    )}
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    className="mt-2"
                    disabled={saveRoles.isPending}
                    onClick={() => saveRoles.mutate(undefined)}
                  >
                    {t("Save roles", "حفظ الأدوار")}
                  </Button>
                </div>
                <div>
                  <p className="mb-1 text-sm font-semibold">
                    {t("Direct permissions", "صلاحيات مباشرة")}
                  </p>
                  <p className="mb-2 text-xs text-muted-foreground">
                    {t("Effective now:", "الفعّالة حاليًا:")}{" "}
                    <span dir="ltr">{(effectiveQ.data ?? []).join(", ") || "—"}</span>
                  </p>
                  <div className="grid max-h-56 gap-1.5 overflow-y-auto">
                    {(permsQ.data ?? []).map((code) => (
                      <label
                        key={code}
                        className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-muted"
                      >
                        <Checkbox
                          checked={(directPerms ?? []).includes(code)}
                          onCheckedChange={(v) =>
                            setDirectPerms(
                              v
                                ? [...(directPerms ?? []), code]
                                : (directPerms ?? []).filter((x) => x !== code),
                            )
                          }
                        />
                        <span dir="ltr">{code}</span>
                      </label>
                    ))}
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    className="mt-2"
                    disabled={directPerms === null || savePerms.isPending}
                    onClick={() => savePerms.mutate(undefined)}
                  >
                    {t("Save permissions", "حفظ الصلاحيات")}
                  </Button>
                </div>
                <div>
                  <p className="mb-2 text-sm font-semibold">
                    {t("Preparation stations", "محطات التحضير")}
                  </p>
                  <div className="grid gap-1.5">
                    {(stationsQ.data ?? []).map((st) => (
                      <label
                        key={st.id}
                        className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-muted"
                      >
                        <Checkbox
                          checked={stationIds.includes(st.id)}
                          onCheckedChange={(v) =>
                            setStationIds(
                              v ? [...stationIds, st.id] : stationIds.filter((x) => x !== st.id),
                            )
                          }
                        />
                        {st.name}
                      </label>
                    ))}
                    {(stationsQ.data?.length ?? 0) === 0 && (
                      <p className="text-sm text-muted-foreground">
                        {t("No stations in this branch yet.", "لا توجد محطات في هذا الفرع بعد.")}
                      </p>
                    )}
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    className="mt-2"
                    disabled={saveStations.isPending}
                    onClick={() => saveStations.mutate(undefined)}
                  >
                    {t("Save stations", "حفظ المحطات")}
                  </Button>
                </div>
              </>
            )}
          </div>
        )}
        <div className="flex justify-end gap-2 border-t px-6 py-4">
          <Button variant="outline" onClick={onClose}>
            {t("Cancel", "إلغاء")}
          </Button>
          <Button disabled={save.isPending} onClick={onSave}>
            {t("Save", "حفظ")}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
