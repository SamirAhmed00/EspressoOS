import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Clock, MapPin, Pencil, Phone, Plus, Printer, Store } from "lucide-react";
import { PageHeader } from "@/components/app/PageHeader";
import { Field } from "@/components/app/Field";
import { StatusBadge } from "@/components/app/StatusBadge";
import { EmptyState } from "@/components/app/EmptyState";
import { QueryState } from "@/components/owner/QueryState";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useI18n } from "@/lib/i18n";
import { tapi } from "@/lib/api/client";
import {
  listAll,
  n,
  qs,
  statusKey,
  statusLabel,
  tpost,
  tput,
  useTMutation,
  useTQuery,
  type Branch,
  type DashboardResponse,
} from "@/components/owner/api";
import { ymd } from "@/components/owner/scope";

export const Route = createFileRoute("/owner/branches")({ component: BranchesPage });

interface BranchExtras {
  tables: number;
  staff: number;
  salesToday: number;
  connectorStatus?: string;
}

function BranchesPage() {
  const { t, money, num } = useI18n();
  const branchesQ = useTQuery<Branch[]>(["owner", "branches"], () => listAll<Branch>("/branches"));
  const branches = branchesQ.data ?? [];
  const extrasQ = useTQuery<Record<string, BranchExtras>>(
    ["owner", "branch-extras", branches.map((b) => b.id).join(",")],
    async () => {
      const today = ymd(Date.now());
      const entries = await Promise.all(
        branches.map(async (b) => {
          const [tables, staff, dash, connectors] = await Promise.all([
            listAll(`/branches/${b.id}/tables`).catch(() => []),
            listAll("/staff", { BranchId: b.id, IsActive: true }).catch(() => []),
            tapi<DashboardResponse>(
              `/dashboard${qs({ from: today, to: today, branchId: b.id })}`,
            ).catch(() => null),
            tapi<{ status: string }[]>(`/branches/${b.id}/print-connectors`).catch(() => []),
          ]);
          return [
            b.id,
            {
              tables: tables.length,
              staff: staff.length,
              salesToday: dash ? n(dash.metrics.sales) : 0,
              connectorStatus: connectors[0]?.status,
            },
          ] as const;
        }),
      );
      return Object.fromEntries(entries);
    },
    { enabled: branches.length > 0 },
  );
  const [edit, setEdit] = useState<{ b: Partial<Branch>; isNew: boolean } | null>(null);
  const lifecycle = useTMutation(
    ({ b, action }: { b: Branch; action: "suspend" | "reactivate" | "retire" }) =>
      tpost(`/branches/${b.id}/${action}`, { concurrencyToken: b.concurrencyToken }),
    { invalidate: [["owner", "branches"]], success: t("Branch updated", "تم تحديث الفرع") },
  );
  return (
    <>
      <PageHeader
        title={t("Branches", "الفروع")}
        description={t(
          "Each branch has its own tables, staff, stock and local printer.",
          "لكل فرع طاولاته وفريقه ومخزونه وطابعته المحلية.",
        )}
        actions={
          <Button
            onClick={() =>
              setEdit({
                b: { name: "", address: "", contactPhone: "", openingHoursSummary: "" },
                isNew: true,
              })
            }
          >
            <Plus />
            {t("Add branch", "إضافة فرع")}
          </Button>
        }
      />
      <QueryState
        isLoading={branchesQ.isLoading}
        error={branchesQ.error}
        refetch={() => void branchesQ.refetch()}
      >
        {branches.length === 0 ? (
          <EmptyState
            icon={Store}
            title={t("No branches yet", "لا توجد فروع بعد")}
            description={t(
              "Add your first branch to start taking orders.",
              "أضف أول فرع لبدء استقبال الطلبات.",
            )}
          />
        ) : (
          <ul className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
            {branches.map((b, i) => {
              const ex = extrasQ.data?.[b.id];
              const active = statusKey(b.lifecycleStatus) === "active";
              return (
                <li
                  key={b.id}
                  className="row-in surface-card overflow-hidden"
                  style={{ animationDelay: `${i * 50}ms` }}
                >
                  <div className="flex items-start gap-3 bg-espresso-gradient p-5 text-on-dark">
                    <span className="grid size-11 place-items-center rounded-xl bg-on-dark/10">
                      <Store className="size-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-lg font-bold">{b.name}</p>
                      <p className="flex items-center gap-1 text-xs opacity-80">
                        <MapPin className="size-3" />
                        {b.address || "—"}
                      </p>
                    </div>
                    <Button
                      size="icon-sm"
                      variant="ghost-dark"
                      onClick={() => setEdit({ b, isNew: false })}
                      aria-label={t("Edit", "تعديل")}
                    >
                      <Pencil />
                    </Button>
                  </div>
                  <div className="grid grid-cols-3 divide-x divide-border text-center rtl:divide-x-reverse">
                    <div className="p-3">
                      <p className="num font-bold">{money(ex?.salesToday ?? 0)}</p>
                      <p className="text-[11px] text-muted-foreground">{t("Today", "اليوم")}</p>
                    </div>
                    <div className="p-3">
                      <p className="num font-bold">{num(ex?.tables ?? 0)}</p>
                      <p className="text-[11px] text-muted-foreground">{t("Tables", "طاولات")}</p>
                    </div>
                    <div className="p-3">
                      <p className="num font-bold">{num(ex?.staff ?? 0)}</p>
                      <p className="text-[11px] text-muted-foreground">{t("Staff", "موظفين")}</p>
                    </div>
                  </div>
                  <div className="space-y-3 border-t p-4 text-sm">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <Phone className="size-3.5" />
                        <span dir="ltr">{b.contactPhone || "—"}</span>
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock className="size-3.5" />
                        <span dir="ltr">{b.openingHoursSummary || "—"}</span>
                      </span>
                    </div>
                    <div className="flex items-center gap-2 rounded-xl bg-muted p-3">
                      <Printer className="size-4" />
                      <div className="flex-1">
                        <p className="font-semibold">
                          {t("Local print connector", "موصل الطباعة المحلي")}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {t(
                            "Status is reported by the connector itself.",
                            "الحالة يبلّغها الموصل نفسه.",
                          )}
                        </p>
                      </div>
                      {ex?.connectorStatus ? (
                        <StatusBadge
                          status={statusKey(ex.connectorStatus)}
                          label={statusLabel(ex.connectorStatus, t)}
                        />
                      ) : (
                        <StatusBadge status="inactive" label={t("Not connected", "غير متصل")} />
                      )}
                    </div>
                    <label className="flex items-center justify-between">
                      <StatusBadge
                        status={statusKey(b.lifecycleStatus)}
                        label={statusLabel(b.lifecycleStatus, t)}
                      />
                      <span className="flex items-center gap-2 text-xs">
                        {t("Accepting orders", "يستقبل الطلبات")}
                        <Switch
                          checked={active}
                          disabled={
                            lifecycle.isPending || statusKey(b.lifecycleStatus) === "retired"
                          }
                          onCheckedChange={(v) =>
                            lifecycle.mutate({ b, action: v ? "reactivate" : "suspend" })
                          }
                        />
                      </span>
                    </label>
                    {statusKey(b.lifecycleStatus) !== "retired" && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-destructive"
                        disabled={lifecycle.isPending}
                        onClick={() => lifecycle.mutate({ b, action: "retire" })}
                      >
                        {t("Retire branch", "إيقاف الفرع نهائيًا")}
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </QueryState>
      <BranchDialog edit={edit} onClose={() => setEdit(null)} />
    </>
  );
}

function BranchDialog({
  edit,
  onClose,
}: {
  edit: { b: Partial<Branch>; isNew: boolean } | null;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const [b, setB] = useState<Partial<Branch> | null>(null);
  const [err, setErr] = useState<Record<string, string>>({});
  if (edit && (b === null || (b?.id !== edit.b.id && !(edit.isNew && b && !b.id)))) {
    setB(edit.b);
    setErr({});
  }
  const save = useTMutation(
    async () => {
      const body = {
        name: b!.name?.trim(),
        address: b!.address || null,
        contactPhone: b!.contactPhone || null,
        openingHoursSummary: b!.openingHoursSummary || null,
      };
      return edit?.isNew
        ? tpost("/branches", body)
        : tput(`/branches/${b!.id}`, { ...body, concurrencyToken: b!.concurrencyToken });
    },
    {
      invalidate: [["owner", "branches"]],
      success: edit?.isNew
        ? t("Branch added — add its tables next", "تمت إضافة الفرع — أضف طاولاته الآن")
        : t("Branch saved", "تم حفظ الفرع"),
    },
  );
  const onSave = () => {
    if (!b) return;
    const e: Record<string, string> = {};
    if (!b.name?.trim()) e.name = t("Name is required.", "الاسم مطلوب.");
    if (b.contactPhone && !/^\+?[\d\s-]{8,}$/.test(b.contactPhone))
      e.phone = t("Enter a valid phone number.", "أدخل رقم هاتف صحيح.");
    setErr(e);
    if (Object.keys(e).length) return;
    save.mutate(undefined, {
      onSuccess: () => {
        onClose();
        setB(null);
      },
    });
  };
  return (
    <Dialog
      open={!!edit}
      onOpenChange={(o) => {
        if (!o) {
          onClose();
          setB(null);
        }
      }}
    >
      <DialogContent className="rounded-2xl sm:max-w-lg">
        <DialogHeader className="text-start">
          <DialogTitle>
            {edit?.isNew ? t("Add branch", "إضافة فرع") : t("Edit branch", "تعديل الفرع")}
          </DialogTitle>
        </DialogHeader>
        {b && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("Name", "الاسم")} required error={err.name} className="sm:col-span-2">
              <Input value={b.name ?? ""} onChange={(e) => setB({ ...b, name: e.target.value })} />
            </Field>
            <Field label={t("Address", "العنوان")} className="sm:col-span-2">
              <Input
                value={b.address ?? ""}
                onChange={(e) => setB({ ...b, address: e.target.value })}
              />
            </Field>
            <Field label={t("Phone", "الهاتف")} error={err.phone}>
              <Input
                dir="ltr"
                inputMode="tel"
                value={b.contactPhone ?? ""}
                onChange={(e) => setB({ ...b, contactPhone: e.target.value })}
                placeholder="+20 10 0000 0000"
              />
            </Field>
            <Field label={t("Opening hours", "مواعيد العمل")}>
              <Input
                dir="ltr"
                value={b.openingHoursSummary ?? ""}
                onChange={(e) => setB({ ...b, openingHoursSummary: e.target.value })}
                placeholder="08:00 – 01:00"
              />
            </Field>
          </div>
        )}
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose}>
            {t("Cancel", "إلغاء")}
          </Button>
          <Button disabled={save.isPending} onClick={onSave}>
            {t("Save", "حفظ")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
