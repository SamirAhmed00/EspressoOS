import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  ChefHat,
  Copy,
  Pencil,
  Plug,
  Plus,
  Printer,
  RotateCcw,
  Route as RouteIcon,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeader, Section } from "@/components/app/PageHeader";
import { Field } from "@/components/app/Field";
import { StatusBadge } from "@/components/app/StatusBadge";
import { EmptyState } from "@/components/app/EmptyState";
import { ConfirmDialog } from "@/components/app/ConfirmDialog";
import { QueryState } from "@/components/owner/QueryState";
import { useOwnerScope } from "@/components/owner/scope";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useI18n } from "@/lib/i18n";
import { tapi } from "@/lib/api/client";
import {
  listAll,
  n,
  statusKey,
  statusLabel,
  tpost,
  tput,
  useTMutation,
  useTQuery,
  type Num,
} from "@/components/owner/api";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/owner/printing")({ component: PrintingPage });

interface Station {
  id: string;
  branchId: string;
  name: string;
  status: string;
  sortOrder: Num;
  concurrencyToken: string;
}
interface PrinterRow {
  id: string;
  branchId: string;
  stationId?: string | null;
  name: string;
  profile: string;
  connectionKind: string;
  status: string;
  concurrencyToken: string;
}
interface Connector {
  id: string;
  branchId: string;
  name: string;
  status: string;
  lastSeenAt?: string | null;
  createdAt: string;
}
interface PrintRoute {
  id: string;
  branchId: string;
  stationId?: string | null;
  documentType: string;
  printerId: string;
}
interface PrintJob {
  id: string;
  branchId: string;
  printerId: string;
  documentType: string;
  sourceType: string;
  status: string;
  attempts: Num;
  maxAttempts: Num;
  lastErrorCode?: string | null;
  createdAt: string;
}

function useBranchPicker() {
  const { branches, branchId } = useOwnerScope();
  const [br, setBr] = useState("");
  const active = branchId ?? (branches.some((b) => b.id === br) ? br : (branches[0]?.id ?? ""));
  return { branches, branchId, active, setBr };
}

function PrintingPage() {
  const { t } = useI18n();
  const { branches, branchId, active, setBr } = useBranchPicker();
  return (
    <>
      <PageHeader
        title={t("Printing & stations", "الطباعة والمحطات")}
        description={t(
          "Preparation stations, printers, print connectors, routes and jobs for each branch.",
          "محطات التحضير والطابعات وموصلات ومسارات ومهام الطباعة لكل فرع.",
        )}
        actions={
          !branchId && branches.length > 0 ? (
            <Select value={active} onValueChange={setBr}>
              <SelectTrigger className="w-48">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {branches.map((b) => (
                  <SelectItem key={b.id} value={b.id}>
                    {b.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : undefined
        }
      />
      {!active ? (
        <EmptyState icon={Printer} title={t("Add a branch first", "أضف فرعًا أولًا")} />
      ) : (
        <Tabs defaultValue="stations">
          <div className="-mx-1 mb-4 overflow-x-auto px-1">
            <TabsList className="rounded-xl">
              <TabsTrigger value="stations">
                <ChefHat className="size-4" />
                {t("Stations", "المحطات")}
              </TabsTrigger>
              <TabsTrigger value="printers">
                <Printer className="size-4" />
                {t("Printers", "الطابعات")}
              </TabsTrigger>
              <TabsTrigger value="connectors">
                <Plug className="size-4" />
                {t("Connectors", "الموصلات")}
              </TabsTrigger>
              <TabsTrigger value="routes">
                <RouteIcon className="size-4" />
                {t("Print routes", "مسارات الطباعة")}
              </TabsTrigger>
              <TabsTrigger value="jobs">
                <RotateCcw className="size-4" />
                {t("Print jobs", "مهام الطباعة")}
              </TabsTrigger>
            </TabsList>
          </div>
          <TabsContent value="stations">
            <Stations branchId={active} />
          </TabsContent>
          <TabsContent value="printers">
            <Printers branchId={active} />
          </TabsContent>
          <TabsContent value="connectors">
            <Connectors branchId={active} />
          </TabsContent>
          <TabsContent value="routes">
            <Routes branchId={active} />
          </TabsContent>
          <TabsContent value="jobs">
            <Jobs branchId={active} />
          </TabsContent>
        </Tabs>
      )}
    </>
  );
}

function useStations(branchId: string) {
  return useTQuery<Station[]>(["owner", "stations", branchId], () =>
    listAll<Station>(`/branches/${branchId}/stations`),
  );
}
function usePrinters(branchId: string) {
  return useTQuery<PrinterRow[]>(["owner", "printers", branchId], () =>
    tapi<PrinterRow[]>(`/branches/${branchId}/printers`),
  );
}

function Stations({ branchId }: { branchId: string }) {
  const { t, num } = useI18n();
  const q = useStations(branchId);
  const stations = (q.data ?? []).slice().sort((a, b) => n(a.sortOrder) - n(b.sortOrder));
  const [edit, setEdit] = useState<{ s: Partial<Station>; isNew: boolean } | null>(null);
  const lifecycle = useTMutation(
    ({ s, action }: { s: Station; action: "deactivate" | "reactivate" }) =>
      tpost(`/branches/${branchId}/stations/${s.id}/${action}`, {
        concurrencyToken: s.concurrencyToken,
      }),
    {
      invalidate: [["owner", "stations", branchId]],
      success: t("Station updated", "تم تحديث المحطة"),
    },
  );
  return (
    <Section
      title={t("Preparation stations", "محطات التحضير")}
      description={t(
        "Assign products to stations from the product editor, and staff to stations from the staff editor.",
        "عيّن الأصناف للمحطات من محرر الصنف، والموظفين من محرر الموظف.",
      )}
      actions={
        <Button
          size="sm"
          onClick={() => setEdit({ s: { name: "", sortOrder: stations.length + 1 }, isNew: true })}
        >
          <Plus />
          {t("New station", "محطة جديدة")}
        </Button>
      }
    >
      <QueryState isLoading={q.isLoading} error={q.error} refetch={() => void q.refetch()} rows={2}>
        {stations.length === 0 ? (
          <EmptyState
            icon={ChefHat}
            title={t("No stations yet", "لا محطات بعد")}
            description={t(
              "Create stations like Bar and Kitchen to route order items.",
              "أنشئ محطات مثل البار والمطبخ لتوجيه أصناف الطلبات.",
            )}
          />
        ) : (
          <ul className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
            {stations.map((s, i) => {
              const active = statusKey(s.status) === "active";
              return (
                <li
                  key={s.id}
                  className={cn("row-in surface-card p-4", !active && "opacity-70")}
                  style={{ animationDelay: `${i * 30}ms` }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="flex items-center gap-2 font-bold">
                      <ChefHat className="size-5 text-secondary" />
                      {s.name}
                    </p>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      onClick={() => setEdit({ s, isNew: false })}
                      aria-label={t("Edit", "تعديل")}
                    >
                      <Pencil />
                    </Button>
                  </div>
                  <p className="num mt-1 text-xs text-muted-foreground">
                    {t("Sort order", "ترتيب العرض")} {num(n(s.sortOrder))}
                  </p>
                  <div className="mt-3 flex items-center justify-between">
                    <StatusBadge status={statusKey(s.status)} label={statusLabel(s.status, t)} />
                    <label className="flex items-center gap-1.5 text-xs font-semibold">
                      <Switch
                        className="scale-75"
                        checked={active}
                        disabled={lifecycle.isPending}
                        onCheckedChange={(v) =>
                          lifecycle.mutate({ s, action: v ? "reactivate" : "deactivate" })
                        }
                      />
                      {t("Active", "مفعّلة")}
                    </label>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </QueryState>
      <StationDialog branchId={branchId} edit={edit} onClose={() => setEdit(null)} />
    </Section>
  );
}

function StationDialog({
  branchId,
  edit,
  onClose,
}: {
  branchId: string;
  edit: { s: Partial<Station>; isNew: boolean } | null;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const [name, setName] = useState("");
  const [sortOrder, setSortOrder] = useState(1);
  useEffect(() => {
    if (edit) {
      setName(edit.s.name ?? "");
      setSortOrder(n(edit.s.sortOrder) || 1);
    }
  }, [edit]);
  const save = useTMutation(
    () =>
      edit?.isNew
        ? tpost(`/branches/${branchId}/stations`, { name: name.trim(), sortOrder })
        : tput(`/branches/${branchId}/stations/${edit!.s.id}`, {
            name: name.trim(),
            sortOrder,
            concurrencyToken: edit!.s.concurrencyToken,
          }),
    { invalidate: [["owner", "stations", branchId]], success: t("Station saved", "تم حفظ المحطة") },
  );
  return (
    <Dialog open={!!edit} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="rounded-2xl">
        <DialogHeader className="text-start">
          <DialogTitle>
            {edit?.isNew ? t("New station", "محطة جديدة") : t("Edit station", "تعديل المحطة")}
          </DialogTitle>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("Name", "الاسم")} required>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("Bar / Kitchen", "البار / المطبخ")}
            />
          </Field>
          <Field label={t("Sort order", "ترتيب العرض")}>
            <Input
              type="number"
              value={sortOrder}
              onChange={(e) => setSortOrder(Number(e.target.value))}
            />
          </Field>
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

function Printers({ branchId }: { branchId: string }) {
  const { t } = useI18n();
  const q = usePrinters(branchId);
  const stationsQ = useStations(branchId);
  const [edit, setEdit] = useState<{ p: Partial<PrinterRow>; isNew: boolean } | null>(null);
  const lifecycle = useTMutation(
    ({ p, action }: { p: PrinterRow; action: "deactivate" | "reactivate" }) =>
      tpost(`/branches/${branchId}/printers/${p.id}/${action}`, {
        concurrencyToken: p.concurrencyToken,
      }),
    {
      invalidate: [["owner", "printers", branchId]],
      success: t("Printer updated", "تم تحديث الطابعة"),
    },
  );
  return (
    <Section
      title={t("Printers", "الطابعات")}
      description={t(
        "Status is reported by the print connector; it can't be toggled here.",
        "الحالة يبلّغها موصل الطباعة؛ لا يمكن تبديلها من هنا.",
      )}
      actions={
        <Button
          size="sm"
          onClick={() => setEdit({ p: { name: "", profile: "", connectionKind: "" }, isNew: true })}
        >
          <Plus />
          {t("Register printer", "تسجيل طابعة")}
        </Button>
      }
    >
      <QueryState isLoading={q.isLoading} error={q.error} refetch={() => void q.refetch()} rows={2}>
        {(q.data?.length ?? 0) === 0 ? (
          <EmptyState icon={Printer} title={t("No printers registered", "لا طابعات مسجلة")} />
        ) : (
          <ul className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
            {q.data!.map((p, i) => {
              const inactive = ["inactive", "deactivated", "disabled"].includes(
                statusKey(p.status),
              );
              return (
                <li
                  key={p.id}
                  className={cn("row-in surface-card p-4", inactive && "opacity-70")}
                  style={{ animationDelay: `${i * 30}ms` }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="flex items-center gap-2 font-bold">
                      <Printer className="size-5 text-secondary" />
                      {p.name}
                    </p>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      onClick={() => setEdit({ p, isNew: false })}
                      aria-label={t("Edit", "تعديل")}
                    >
                      <Pencil />
                    </Button>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {[
                      p.profile,
                      p.connectionKind,
                      stationsQ.data?.find((s) => s.id === p.stationId)?.name,
                    ]
                      .filter(Boolean)
                      .join(" · ") || "—"}
                  </p>
                  <div className="mt-3 flex items-center justify-between">
                    <StatusBadge status={statusKey(p.status)} label={statusLabel(p.status, t)} />
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={lifecycle.isPending}
                      onClick={() =>
                        lifecycle.mutate({ p, action: inactive ? "reactivate" : "deactivate" })
                      }
                    >
                      {inactive ? t("Reactivate", "إعادة تفعيل") : t("Deactivate", "إيقاف")}
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </QueryState>
      <PrinterDialog
        branchId={branchId}
        edit={edit}
        stations={stationsQ.data ?? []}
        onClose={() => setEdit(null)}
      />
    </Section>
  );
}

function PrinterDialog({
  branchId,
  edit,
  stations,
  onClose,
}: {
  branchId: string;
  edit: { p: Partial<PrinterRow>; isNew: boolean } | null;
  stations: Station[];
  onClose: () => void;
}) {
  const { t } = useI18n();
  const [p, setP] = useState<Partial<PrinterRow> | null>(null);
  useEffect(() => {
    if (edit) setP(edit.p);
  }, [edit]);
  const save = useTMutation(
    () => {
      const body = {
        name: p!.name?.trim() || null,
        stationId: p!.stationId ?? null,
        profile: p!.profile?.trim() || null,
        connectionKind: p!.connectionKind?.trim() || null,
      };
      return edit?.isNew
        ? tpost(`/branches/${branchId}/printers`, body)
        : tput(`/branches/${branchId}/printers/${p!.id}`, {
            ...body,
            concurrencyToken: p!.concurrencyToken,
          });
    },
    {
      invalidate: [["owner", "printers", branchId]],
      success: t("Printer saved", "تم حفظ الطابعة"),
    },
  );
  return (
    <Dialog open={!!edit} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="rounded-2xl">
        <DialogHeader className="text-start">
          <DialogTitle>
            {edit?.isNew
              ? t("Register printer", "تسجيل طابعة")
              : t("Edit printer", "تعديل الطابعة")}
          </DialogTitle>
        </DialogHeader>
        {p && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("Name", "الاسم")} className="sm:col-span-2">
              <Input value={p.name ?? ""} onChange={(e) => setP({ ...p, name: e.target.value })} />
            </Field>
            <Field label={t("Station (optional)", "المحطة (اختياري)")}>
              <Select
                value={p.stationId ?? "none"}
                onValueChange={(v) => setP({ ...p, stationId: v === "none" ? null : v })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">{t("None", "بدون")}</SelectItem>
                  {stations.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label={t("Profile", "الملف")}>
              <Input
                dir="ltr"
                value={p.profile ?? ""}
                onChange={(e) => setP({ ...p, profile: e.target.value })}
                placeholder="80mm / 58mm"
              />
            </Field>
            <Field label={t("Connection kind", "نوع الاتصال")} className="sm:col-span-2">
              <Input
                dir="ltr"
                value={p.connectionKind ?? ""}
                onChange={(e) => setP({ ...p, connectionKind: e.target.value })}
                placeholder="USB / Network / Bluetooth"
              />
            </Field>
          </div>
        )}
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose}>
            {t("Cancel", "إلغاء")}
          </Button>
          <Button
            disabled={save.isPending}
            onClick={() => save.mutate(undefined, { onSuccess: onClose })}
          >
            {t("Save", "حفظ")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Connectors({ branchId }: { branchId: string }) {
  const { t, dateTime } = useI18n();
  const q = useTQuery<Connector[]>(["owner", "print-connectors", branchId], () =>
    tapi<Connector[]>(`/branches/${branchId}/print-connectors`),
  );
  const [name, setName] = useState("");
  const [createdKey, setCreatedKey] = useState<string | null>(null);
  const [revoke, setRevoke] = useState<Connector | null>(null);
  const create = useTMutation(
    () =>
      tpost<{ key: string }>(`/branches/${branchId}/print-connectors`, {
        name: name.trim() || null,
      }),
    {
      invalidate: [["owner", "print-connectors", branchId]],
      success: t("Connector created", "تم إنشاء الموصل"),
    },
  );
  const doRevoke = useTMutation(
    (c: Connector) => tpost(`/branches/${branchId}/print-connectors/${c.id}/revoke`),
    {
      invalidate: [["owner", "print-connectors", branchId]],
      success: t("Connector revoked", "تم إلغاء الموصل"),
    },
  );
  return (
    <Section
      title={t("Print connectors", "موصلات الطباعة")}
      description={t(
        "The local app that claims print jobs and sends them to printers. Its key is shown once at creation.",
        "التطبيق المحلي الذي يستلم مهام الطباعة ويرسلها للطابعات. يظهر مفتاحه مرة واحدة عند الإنشاء.",
      )}
    >
      <div className="mb-4 flex flex-wrap gap-2">
        <Input
          className="max-w-xs"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t("Connector name (optional)", "اسم الموصل (اختياري)")}
        />
        <Button
          disabled={create.isPending}
          onClick={() =>
            create.mutate(undefined, {
              onSuccess: (r) => {
                setCreatedKey(r.key);
                setName("");
              },
            })
          }
        >
          <Plus />
          {t("Create connector", "إنشاء موصل")}
        </Button>
      </div>
      {createdKey && (
        <div className="mb-4 flex items-center gap-2 rounded-xl bg-warning-soft p-3 text-sm">
          <code className="num flex-1 break-all font-mono text-xs" dir="ltr">
            {createdKey}
          </code>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label={t("Copy key", "نسخ المفتاح")}
            onClick={() => {
              navigator.clipboard?.writeText(createdKey);
              toast.success(t("Key copied", "تم نسخ المفتاح"));
            }}
          >
            <Copy />
          </Button>
          <span className="text-xs">
            {t(
              "Save this key now — it won't be shown again.",
              "احفظ هذا المفتاح الآن — لن يظهر مرة أخرى.",
            )}
          </span>
        </div>
      )}
      <QueryState isLoading={q.isLoading} error={q.error} refetch={() => void q.refetch()} rows={2}>
        {(q.data?.length ?? 0) === 0 ? (
          <EmptyState icon={Plug} title={t("No connectors yet", "لا موصلات بعد")} />
        ) : (
          <ul className="divide-y divide-border">
            {q.data!.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
                <Plug className="size-4 text-secondary" />
                <span className="flex-1 font-semibold">{c.name}</span>
                <span className="num text-xs text-muted-foreground">
                  {c.lastSeenAt
                    ? `${t("Last seen", "آخر ظهور")} ${dateTime(c.lastSeenAt)}`
                    : t("Never seen", "لم يظهر بعد")}
                </span>
                <StatusBadge status={statusKey(c.status)} label={statusLabel(c.status, t)} />
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-destructive"
                  onClick={() => setRevoke(c)}
                >
                  <Trash2 />
                  {t("Revoke", "إلغاء")}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </QueryState>
      <ConfirmDialog
        open={!!revoke}
        onOpenChange={(o) => !o && setRevoke(null)}
        destructive
        title={t("Revoke this connector?", "إلغاء هذا الموصل؟")}
        description={t(
          "It will no longer be able to claim print jobs for this branch.",
          "لن يتمكن من استلام مهام طباعة لهذا الفرع.",
        )}
        confirmLabel={t("Revoke", "إلغاء")}
        onConfirm={() => {
          if (revoke) doRevoke.mutate(revoke);
        }}
      />
    </Section>
  );
}

function Routes({ branchId }: { branchId: string }) {
  const { t } = useI18n();
  const routesQ = useTQuery<PrintRoute[]>(["owner", "print-routes", branchId], () =>
    tapi<PrintRoute[]>(`/branches/${branchId}/print-routes`),
  );
  const printersQ = usePrinters(branchId);
  const stationsQ = useStations(branchId);
  const [stationId, setStationId] = useState("none");
  const [documentType, setDocumentType] = useState("");
  const [printerId, setPrinterId] = useState("");
  const save = useTMutation(
    () =>
      tput(`/branches/${branchId}/print-routes`, {
        stationId: stationId === "none" ? null : stationId,
        documentType: documentType.trim() || null,
        printerId,
      }),
    {
      invalidate: [["owner", "print-routes", branchId]],
      success: t("Print route saved", "تم حفظ مسار الطباعة"),
    },
  );
  const printerName = (id: string) => printersQ.data?.find((p) => p.id === id)?.name ?? id;
  const stationName = (id?: string | null) =>
    id ? (stationsQ.data?.find((s) => s.id === id)?.name ?? id) : t("All stations", "كل المحطات");
  return (
    <Section
      title={t("Print routes", "مسارات الطباعة")}
      description={t(
        "Which printer receives which document type, optionally per station.",
        "أي طابعة تستقبل أي نوع مستند، اختياريًا لكل محطة.",
      )}
    >
      <QueryState
        isLoading={routesQ.isLoading}
        error={routesQ.error}
        refetch={() => void routesQ.refetch()}
        rows={2}
      >
        {(routesQ.data?.length ?? 0) === 0 ? (
          <EmptyState icon={RouteIcon} title={t("No print routes yet", "لا مسارات طباعة بعد")} />
        ) : (
          <ul className="mb-5 divide-y divide-border">
            {routesQ.data!.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
                <span className="font-semibold">{r.documentType}</span>
                <span className="text-muted-foreground">{stationName(r.stationId)}</span>
                <span aria-hidden>→</span>
                <span className="flex items-center gap-1.5">
                  <Printer className="size-4 text-secondary" />
                  {printerName(r.printerId)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </QueryState>
      <div className="grid gap-4 rounded-2xl border p-4 sm:grid-cols-3">
        <Field label={t("Station (optional)", "المحطة (اختياري)")}>
          <Select value={stationId} onValueChange={setStationId}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">{t("All stations", "كل المحطات")}</SelectItem>
              {(stationsQ.data ?? []).map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field
          label={t("Document type", "نوع المستند")}
          hint={t(
            "Use the exact type the backend emits (e.g. Receipt, KitchenTicket).",
            "استخدم النوع الدقيق الذي يصدره الباك إند (مثل Receipt، KitchenTicket).",
          )}
        >
          <Input
            dir="ltr"
            value={documentType}
            onChange={(e) => setDocumentType(e.target.value)}
            placeholder="Receipt"
          />
        </Field>
        <Field label={t("Printer", "الطابعة")} required>
          <Select value={printerId} onValueChange={setPrinterId}>
            <SelectTrigger>
              <SelectValue placeholder={t("Choose…", "اختر…")} />
            </SelectTrigger>
            <SelectContent>
              {(printersQ.data ?? []).map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <div className="sm:col-span-3 flex justify-end">
          <Button disabled={!printerId || save.isPending} onClick={() => save.mutate(undefined)}>
            {t("Save route", "حفظ المسار")}
          </Button>
        </div>
      </div>
    </Section>
  );
}

function Jobs({ branchId }: { branchId: string }) {
  const { t, num, dateTime } = useI18n();
  const [status, setStatus] = useState("all");
  const q = useTQuery<PrintJob[]>(
    ["owner", "print-jobs", branchId, status],
    () =>
      tapi<PrintJob[]>(
        `/branches/${branchId}/print-jobs${status !== "all" ? `?status=${encodeURIComponent(status)}` : ""}`,
      ),
    { refetchInterval: 15_000 },
  );
  const printersQ = usePrinters(branchId);
  const requeue = useTMutation(
    (j: PrintJob) => tpost(`/branches/${branchId}/print-jobs/${j.id}/requeue`),
    {
      invalidate: [["owner", "print-jobs"]],
      success: t("Print job requeued", "أُعيدت مهمة الطباعة للقائمة"),
    },
  );
  const cancel = useTMutation(
    (j: PrintJob) => tpost(`/branches/${branchId}/print-jobs/${j.id}/cancel`),
    {
      invalidate: [["owner", "print-jobs"]],
      success: t("Print job cancelled", "أُلغيت مهمة الطباعة"),
    },
  );
  const jobs = (q.data ?? []).slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return (
    <Section
      title={t("Print jobs", "مهام الطباعة")}
      description={t(
        "Refreshes automatically. Failed jobs can be requeued.",
        "تتحدث تلقائيًا. يمكن إعادة المهام الفاشلة للقائمة.",
      )}
      actions={
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("All statuses", "كل الحالات")}</SelectItem>
            {["Queued", "Printing", "Printed", "Failed", "Cancelled"].map((s) => (
              <SelectItem key={s} value={s}>
                {statusLabel(s, t)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      }
    >
      <QueryState isLoading={q.isLoading} error={q.error} refetch={() => void q.refetch()} rows={2}>
        {jobs.length === 0 ? (
          <EmptyState icon={Printer} title={t("No print jobs yet", "لا مهام طباعة بعد")} />
        ) : (
          <ul className="divide-y divide-border">
            {jobs.slice(0, 40).map((j) => (
              <li key={j.id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
                <span className="font-semibold">{j.documentType}</span>
                <span className="text-muted-foreground">
                  {printersQ.data?.find((p) => p.id === j.printerId)?.name ?? ""}
                </span>
                <span className="num text-xs text-muted-foreground">
                  {t("Attempts", "المحاولات")} {num(n(j.attempts))}/{num(n(j.maxAttempts))}
                </span>
                {j.lastErrorCode && (
                  <span className="num text-xs text-destructive" dir="ltr">
                    {j.lastErrorCode}
                  </span>
                )}
                <span className="num text-xs text-muted-foreground">{dateTime(j.createdAt)}</span>
                <span className="ms-auto flex items-center gap-2">
                  <StatusBadge status={statusKey(j.status)} label={statusLabel(j.status, t)} />
                  {["failed", "cancelled"].includes(statusKey(j.status)) && (
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={requeue.isPending}
                      onClick={() => requeue.mutate(j)}
                    >
                      <RotateCcw />
                      {t("Retry", "إعادة")}
                    </Button>
                  )}
                  {["queued", "pending"].includes(statusKey(j.status)) && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-destructive"
                      disabled={cancel.isPending}
                      onClick={() => cancel.mutate(j)}
                    >
                      {t("Cancel", "إلغاء")}
                    </Button>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </QueryState>
    </Section>
  );
}
