import { useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  Copy,
  ExternalLink,
  Pencil,
  Plus,
  Printer,
  QrCode as QrIcon,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/app/PageHeader";
import { EmptyState } from "@/components/app/EmptyState";
import { Field } from "@/components/app/Field";
import { ConfirmDialog } from "@/components/app/ConfirmDialog";
import { QrCode } from "@/components/app/QrCard";
import { StatusBadge } from "@/components/app/StatusBadge";
import { QueryState } from "@/components/owner/QueryState";
import { useOwnerScope } from "@/components/owner/scope";
import { printQrSheet } from "@/components/owner/printQr";
import { tableUrl, type TableQrLink } from "@/components/owner/tableUrl";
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
import { useI18n } from "@/lib/i18n";
import { tapi } from "@/lib/api/client";
import {
  listAll,
  n,
  statusKey,
  tget,
  tpost,
  tput,
  useTMutation,
  useTQuery,
  type Num,
} from "@/components/owner/api";

export const Route = createFileRoute("/owner/tables")({ component: TablesPage });

interface TableRow {
  id: string;
  branchId: string;
  number: Num;
  label?: string | null;
  status: string;
  qrCode?: string | null;
  concurrencyToken: string;
}

function TablesPage() {
  const { t, num } = useI18n();
  const { branches, branchId, cafeName } = useOwnerScope();
  const [br, setBr] = useState("");
  const activeBranch =
    branchId ?? (branches.some((b) => b.id === br) ? br : (branches[0]?.id ?? ""));
  const branch = branches.find((b) => b.id === activeBranch);
  const tablesQ = useTQuery<TableRow[]>(
    ["owner", "tables", activeBranch],
    () => listAll<TableRow>(`/branches/${activeBranch}/tables`),
    { enabled: !!activeBranch },
  );
  const sheetQ = useTQuery<TableQrLink[]>(
    ["owner", "tables-qr-sheet", activeBranch],
    tget(`/branches/${activeBranch}/tables/qr-sheet`),
    { enabled: !!activeBranch },
  );
  const tables = (tablesQ.data ?? []).slice().sort((a, b) => n(a.number) - n(b.number));
  const linkFor = (tb: TableRow) => sheetQ.data?.find((l) => l.tableId === tb.id);
  const [qr, setQr] = useState<TableRow | null>(null);
  const [edit, setEdit] = useState<{ tb: Partial<TableRow>; isNew: boolean } | null>(null);
  const [del, setDel] = useState<TableRow | null>(null);
  const [reissue, setReissue] = useState<TableRow | null>(null);
  const [bulk, setBulk] = useState(false);
  const qrRef = useRef<HTMLDivElement>(null);
  const invalidate = [
    ["owner", "tables", activeBranch],
    ["owner", "tables-qr-sheet", activeBranch],
    ["owner", "branch-extras"],
  ];

  const lifecycle = useTMutation(
    ({ tb, action }: { tb: TableRow; action: "deactivate" | "reactivate" }) =>
      tpost(`/branches/${activeBranch}/tables/${tb.id}/${action}`, {
        concurrencyToken: tb.concurrencyToken,
      }),
    { invalidate, success: t("Table updated", "تم تحديث الطاولة") },
  );
  const regenerate = useTMutation(
    (tb: TableRow) =>
      tpost<TableQrLink>(`/branches/${activeBranch}/tables/${tb.id}/qr/regenerate`, {
        concurrencyToken: tb.concurrencyToken,
      }),
    {
      invalidate,
      success: t("New QR issued — old code disabled", "تم إصدار كود جديد وتعطيل القديم"),
    },
  );
  const bulkDeactivate = useTMutation(
    (count: number) => tpost(`/branches/${activeBranch}/tables/bulk-deactivate-highest`, { count }),
    { invalidate, success: t("Highest tables deactivated", "تم إيقاف أعلى الطاولات ترقيمًا") },
  );
  const bulkAdd = useTMutation(
    (count: number) => tpost(`/branches/${activeBranch}/tables/bulk-add`, { count }),
    { invalidate, success: t("Tables added", "تمت إضافة الطاولات") },
  );

  const printAll = () => {
    const nodes = document.querySelectorAll<HTMLElement>("[data-table-qr]");
    const items = Array.from(nodes).map((nd) => ({
      title: `${t("Table", "طاولة")} ${nd.dataset.label}`,
      subtitle: `${cafeName} · ${t("Scan to order", "امسح للطلب")}`,
      svg: nd.querySelector("svg")?.outerHTML ?? "",
    }));
    if (!printQrSheet(items, `${cafeName} — ${branch?.name ?? ""}`))
      toast.error(t("Allow pop-ups to print.", "اسمح بالنوافذ المنبثقة للطباعة."));
  };
  const qrLink = qr ? linkFor(qr) : undefined;

  return (
    <>
      <PageHeader
        title={t("Tables & QR codes", "الطاولات وأكواد QR")}
        description={t(
          "Each table has its own QR. Reissuing a QR disables the old printed code.",
          "لكل طاولة كود QR خاص. إعادة الإصدار تعطل الكود المطبوع القديم.",
        )}
        actions={
          <>
            {!branchId && (
              <Select value={activeBranch} onValueChange={setBr}>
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
            )}
            <Button variant="outline" onClick={printAll} disabled={!tables.length}>
              <Printer />
              {t("Print all", "طباعة الكل")}
            </Button>
            <Button variant="cream" onClick={() => setBulk(true)} disabled={!activeBranch}>
              {t("Add several", "إضافة عدة طاولات")}
            </Button>
            <Button
              onClick={() => setEdit({ tb: { label: "" }, isNew: true })}
              disabled={!activeBranch}
            >
              <Plus />
              {t("Add table", "إضافة طاولة")}
            </Button>
          </>
        }
      />
      <p className="mb-4 text-sm text-muted-foreground">
        {branch?.name} · {num(tables.length)} {t("tables", "طاولة")} ·{" "}
        {num(tables.filter((x) => statusKey(x.status) === "active").length)} {t("active", "مفعّلة")}
      </p>
      <QueryState
        isLoading={tablesQ.isLoading}
        error={tablesQ.error}
        refetch={() => void tablesQ.refetch()}
      >
        {tables.length === 0 ? (
          <EmptyState
            icon={QrIcon}
            title={t("No tables yet", "لا توجد طاولات")}
            description={t(
              "Add tables to generate their QR codes.",
              "أضف الطاولات لإنشاء أكواد QR.",
            )}
          />
        ) : (
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {tables.map((tb, i) => {
              const link = linkFor(tb);
              const active = statusKey(tb.status) === "active";
              return (
                <li
                  key={tb.id}
                  className="row-in surface-card p-4"
                  style={{ animationDelay: `${Math.min(i, 12) * 25}ms` }}
                >
                  <div className="flex items-start gap-3">
                    <button
                      onClick={() => setQr(tb)}
                      className="press shrink-0"
                      aria-label={t("Show QR", "عرض QR")}
                      data-table-qr
                      data-label={tb.label ?? n(tb.number)}
                    >
                      {link ? (
                        <QrCode value={tableUrl(link)} size={72} className="p-1.5" />
                      ) : (
                        <span className="skeleton-shimmer block size-[84px] rounded-2xl" />
                      )}
                    </button>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-lg font-bold">
                          {t("Table", "طاولة")} {tb.label ?? n(tb.number)}
                        </p>
                        <button
                          onClick={() => setEdit({ tb, isNew: false })}
                          className="press grid size-8 place-items-center rounded-lg hover:bg-muted"
                          aria-label={t("Edit", "تعديل")}
                        >
                          <Pencil className="size-4" />
                        </button>
                      </div>
                      <p className="text-xs text-muted-foreground">#{n(tb.number)}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <StatusBadge status={active ? "active" : "inactive"} />
                        <Switch
                          checked={active}
                          disabled={lifecycle.isPending}
                          aria-label={t("Active — accepts QR orders", "مفعّلة — تستقبل طلبات QR")}
                          onCheckedChange={(v) =>
                            lifecycle.mutate({ tb, action: v ? "reactivate" : "deactivate" })
                          }
                        />
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </QueryState>

      <Dialog open={!!qr} onOpenChange={(o) => !o && setQr(null)}>
        <DialogContent className="max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl sm:max-w-md">
          {qr && (
            <>
              <DialogHeader className="text-start">
                <DialogTitle>
                  {t("Table", "طاولة")} {qr.label ?? n(qr.number)}
                </DialogTitle>
                <DialogDescription>{branch?.name}</DialogDescription>
              </DialogHeader>
              <div
                ref={qrRef}
                className="flex w-full min-w-0 flex-col items-center gap-3 rounded-2xl bg-cream-gradient p-6"
              >
                {qrLink ? (
                  <QrCode value={tableUrl(qrLink)} size={200} />
                ) : (
                  <div className="skeleton-shimmer size-[224px] rounded-2xl" />
                )}
                <p className="font-bold">{cafeName}</p>
                <p className="text-xs text-muted-foreground">
                  {t("Scan to view the menu and order", "امسح لعرض القائمة والطلب")}
                </p>
              </div>
              {qrLink && (
                <div className="flex w-full min-w-0 items-center gap-2 rounded-xl bg-muted p-2 text-xs">
                  <code className="min-w-0 flex-1 truncate" dir="ltr">
                    {tableUrl(qrLink)}
                  </code>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={t("Copy link", "نسخ الرابط")}
                    onClick={() => {
                      navigator.clipboard?.writeText(tableUrl(qrLink));
                      toast.success(t("Link copied", "تم نسخ الرابط"));
                    }}
                  >
                    <Copy />
                  </Button>
                </div>
              )}
              {statusKey(qr.status) !== "active" && (
                <p className="text-xs text-warning">
                  {t(
                    "This table is inactive — guests scanning it will see a closed message.",
                    "هذه الطاولة غير مفعلة — سيرى الضيوف رسالة إغلاق.",
                  )}
                </p>
              )}
              <DialogFooter className="w-full min-w-0 flex-wrap gap-2 sm:justify-between">
                <Button variant="ghost" onClick={() => setReissue(qr)}>
                  <RefreshCw />
                  {t("Reissue QR", "إعادة إصدار")}
                </Button>
                <div className="flex gap-2">
                  {qrLink && (
                    <Button variant="outline" asChild>
                      <a href={tableUrl(qrLink)} target="_blank" rel="noreferrer">
                        <ExternalLink />
                        {t("Open", "فتح")}
                      </a>
                    </Button>
                  )}
                  <Button
                    onClick={() => {
                      const svg = qrRef.current?.querySelector("svg")?.outerHTML ?? "";
                      if (
                        !printQrSheet(
                          [
                            {
                              title: `${t("Table", "طاولة")} ${qr.label ?? n(qr.number)}`,
                              subtitle: `${cafeName} · ${t("Scan to order", "امسح للطلب")}`,
                              svg,
                            },
                          ],
                          cafeName,
                        )
                      )
                        toast.error(
                          t("Allow pop-ups to print.", "اسمح بالنوافذ المنبثقة للطباعة."),
                        );
                    }}
                  >
                    <Printer />
                    {t("Print", "طباعة")}
                  </Button>
                </div>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      <TableDialog
        edit={edit}
        branchId={activeBranch}
        onClose={() => setEdit(null)}
        onDelete={(tb) => {
          setEdit(null);
          setDel(tb);
        }}
      />
      <ConfirmDialog
        open={!!reissue}
        onOpenChange={(o) => !o && setReissue(null)}
        title={t("Reissue this QR code?", "إعادة إصدار كود QR؟")}
        description={t(
          "The currently printed QR will stop working immediately. Print and place the new one on the table.",
          "سيتوقف الكود المطبوع حاليًا فورًا. اطبع الكود الجديد وضعه على الطاولة.",
        )}
        confirmLabel={t("Reissue", "إعادة الإصدار")}
        onConfirm={() => {
          if (reissue) regenerate.mutate(reissue);
        }}
      />
      <ConfirmDialog
        open={!!del}
        onOpenChange={(o) => !o && setDel(null)}
        destructive
        title={t("Deactivate this table?", "إيقاف هذه الطاولة؟")}
        description={t(
          "Tables can't be hard-deleted; deactivating stops its QR code from accepting orders.",
          "لا يمكن حذف الطاولات نهائيًا؛ الإيقاف يمنع كود QR من استقبال الطلبات.",
        )}
        confirmLabel={t("Deactivate", "إيقاف")}
        onConfirm={() => {
          if (del) lifecycle.mutate({ tb: del, action: "deactivate" });
        }}
      />
      <BulkDialog
        open={bulk}
        onOpenChange={setBulk}
        start={tables.length + 1}
        onCreate={(count) => bulkAdd.mutate(count)}
        onDeactivateHighest={(count) => bulkDeactivate.mutate(count)}
      />
    </>
  );
}

function TableDialog({
  edit,
  branchId,
  onClose,
  onDelete,
}: {
  edit: { tb: Partial<TableRow>; isNew: boolean } | null;
  branchId: string;
  onClose: () => void;
  onDelete: (t: TableRow) => void;
}) {
  const { t } = useI18n();
  const [label, setLabel] = useState("");
  useEffect(() => {
    if (edit) setLabel(edit.tb.label ?? "");
  }, [edit]);
  const save = useTMutation(
    () =>
      edit?.isNew
        ? tpost(`/branches/${branchId}/tables`, { label: label.trim() || null })
        : tput(`/branches/${branchId}/tables/${edit!.tb.id}`, {
            label: label.trim() || null,
            concurrencyToken: edit!.tb.concurrencyToken,
          }),
    {
      invalidate: [
        ["owner", "tables", branchId],
        ["owner", "tables-qr-sheet", branchId],
      ],
      success: t("Table saved", "تم حفظ الطاولة"),
    },
  );
  return (
    <Dialog open={!!edit} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="rounded-2xl">
        <DialogHeader className="text-start">
          <DialogTitle>
            {edit?.isNew ? t("Add table", "إضافة طاولة") : t("Edit table", "تعديل الطاولة")}
          </DialogTitle>
          <DialogDescription>
            {t(
              "The table number is assigned by the system; the label is optional.",
              "رقم الطاولة يحدده النظام؛ الاسم اختياري.",
            )}
          </DialogDescription>
        </DialogHeader>
        <Field label={t("Table label", "اسم/رقم الطاولة")}>
          <Input value={label} onChange={(e) => setLabel(e.target.value)} />
        </Field>
        <DialogFooter className="gap-2 sm:justify-between">
          {!edit?.isNew && edit?.tb.id ? (
            <Button
              variant="ghost"
              className="text-destructive"
              onClick={() => onDelete(edit.tb as TableRow)}
            >
              <Trash2 />
              {t("Deactivate", "إيقاف")}
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button variant="outline" onClick={onClose}>
              {t("Cancel", "إلغاء")}
            </Button>
            <Button
              disabled={save.isPending}
              onClick={() => save.mutate(undefined, { onSuccess: onClose })}
            >
              {t("Save", "حفظ")}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function BulkDialog({
  open,
  onOpenChange,
  onCreate,
  onDeactivateHighest,
  start,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onCreate: (n: number) => void;
  onDeactivateHighest: (n: number) => void;
  start: number;
}) {
  const { t } = useI18n();
  const [count, setCount] = useState(4);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-2xl sm:max-w-sm">
        <DialogHeader className="text-start">
          <DialogTitle>{t("Add several tables", "إضافة عدة طاولات")}</DialogTitle>
          <DialogDescription>
            {t(`Numbered from ${start}.`, `بالترقيم من ${start}.`)}
          </DialogDescription>
        </DialogHeader>
        <Field
          label={t("How many?", "كم طاولة؟")}
          error={count < 1 || count > 40 ? t("Between 1 and 40.", "بين 1 و 40.") : undefined}
        >
          <Input
            type="number"
            min={1}
            max={40}
            value={count}
            onChange={(e) => setCount(Number(e.target.value))}
          />
        </Field>
        <DialogFooter className="flex-wrap gap-2">
          <Button
            variant="outline"
            className="text-destructive"
            onClick={() => {
              if (count < 1 || count > 40) return;
              onDeactivateHighest(count);
              onOpenChange(false);
            }}
          >
            {t("Deactivate highest", "إيقاف الأعلى ترقيمًا")}
          </Button>
          <Button
            onClick={() => {
              if (count < 1 || count > 40) return;
              onCreate(count);
              onOpenChange(false);
            }}
          >
            {t("Create tables", "إنشاء الطاولات")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
