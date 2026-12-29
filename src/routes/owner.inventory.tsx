import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  AlertTriangle,
  ArrowDownToLine,
  Boxes,
  ClipboardMinus,
  History,
  Package,
  Pencil,
  Plus,
} from "lucide-react";
import { PageHeader } from "@/components/app/PageHeader";
import { Field } from "@/components/app/Field";
import { StatusBadge } from "@/components/app/StatusBadge";
import { EmptyState } from "@/components/app/EmptyState";
import { SearchInput } from "@/components/app/SearchInput";
import { Pager, usePaged } from "@/components/app/Pager";
import { QueryState } from "@/components/owner/QueryState";
import { useOwnerScope, ymd, DAY } from "@/components/owner/scope";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useI18n } from "@/lib/i18n";
import {
  idemHeaders,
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

export const Route = createFileRoute("/owner/inventory")({ component: InventoryPage });

interface Item {
  id: string;
  name: string;
  unit: string;
  lowStockThreshold: Num;
  tracksExpiry: boolean;
  nearExpiryDays: Num;
  status: string;
  concurrencyToken: string;
}
interface Stock {
  itemId: string;
  branchId: string;
  remainingQuantity: Num;
  nearestExpiryDate?: string | null;
}
interface Alert {
  id: string;
  itemId: string;
  itemName: string;
  branchId: string;
  kind: string;
  state: string;
  quantity?: Num | null;
  expiryDate?: string | null;
  raisedAt: string;
}
interface Batch {
  id: string;
  itemId: string;
  branchId: string;
  receivedQuantity: Num;
  remainingQuantity: Num;
  receivedDate: string;
  expiryDate?: string | null;
}
interface Movement {
  id: string;
  itemId: string;
  branchId: string;
  batchId: string;
  type: string;
  quantity: Num;
  reason?: string | null;
  createdAt: string;
}

type Action = { kind: "receive" | "Consume" | "Waste" | "Adjust"; item: Item } | null;
const invalidateInv = [
  ["owner", "inventory-items"],
  ["owner", "inventory-stock"],
  ["owner", "inventory-alerts"],
  ["owner", "inventory-movements"],
  ["owner", "inventory-batches"],
];

function InventoryPage() {
  const { t, num, date } = useI18n();
  const { branches, branchId } = useOwnerScope();
  const [br, setBr] = useState("");
  const b = branchId ?? (branches.some((x) => x.id === br) ? br : (branches[0]?.id ?? ""));
  const [q, setQ] = useState("");
  const [action, setAction] = useState<Action>(null);
  const [detail, setDetail] = useState<Item | null>(null);
  const [edit, setEdit] = useState<{ i: Partial<Item>; isNew: boolean } | null>(null);
  const itemsQ = useTQuery<Item[]>(["owner", "inventory-items"], () => listAll<Item>("/inventory"));
  const stockQ = useTQuery<Stock[]>(
    ["owner", "inventory-stock", b],
    () => listAll<Stock>("/inventory/stock", { BranchId: b }),
    { enabled: !!b },
  );
  const alertsQ = useTQuery<Alert[]>(
    ["owner", "inventory-alerts", b],
    () => listAll<Alert>("/inventory/alerts", { BranchId: b, State: "Open" }),
    { enabled: !!b },
  );
  const stock = new Map((stockQ.data ?? []).map((s) => [s.itemId, s]));
  const items = (itemsQ.data ?? []).filter(
    (i) => !q || i.name.toLowerCase().includes(q.toLowerCase()),
  );
  const alerts = alertsQ.data ?? [];

  return (
    <>
      <PageHeader
        title={t("Inventory", "المخزون")}
        description={t(
          "Operational stock per branch. Quantities are calculated from receive, consume, waste and adjustment records.",
          "مخزون تشغيلي لكل فرع. الكميات تُحسب من سجلات الاستلام والاستهلاك والهدر والتسوية.",
        )}
        actions={
          <>
            {!branchId && (
              <Select value={b} onValueChange={setBr}>
                <SelectTrigger className="w-48">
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
            <Button
              onClick={() =>
                setEdit({
                  i: {
                    name: "",
                    unit: "kg",
                    lowStockThreshold: 1,
                    tracksExpiry: true,
                    nearExpiryDays: 7,
                  },
                  isNew: true,
                })
              }
            >
              <Plus />
              {t("Add item", "إضافة صنف")}
            </Button>
          </>
        }
      />
      {alerts.length > 0 && (
        <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {alerts.slice(0, 6).map((a, i) => (
            <div
              key={a.id}
              className={cn(
                "row-in flex items-center gap-3 rounded-2xl border p-3",
                statusKey(a.kind) === "expired"
                  ? "ring-alert border-destructive/40 bg-danger-soft"
                  : "border-warning/40 bg-warning-soft",
              )}
              style={{ animationDelay: `${i * 40}ms` }}
            >
              <AlertTriangle
                className={cn(
                  "size-5 shrink-0",
                  statusKey(a.kind) === "expired" ? "text-destructive" : "text-warning",
                )}
              />
              <div className="min-w-0 flex-1 text-sm">
                <p className="truncate font-semibold">{a.itemName}</p>
                <p className="num text-xs text-muted-foreground">
                  {a.quantity != null ? `${num(n(a.quantity), 2)}` : ""}
                  {a.expiryDate ? ` · ${date(a.expiryDate)}` : ""}
                </p>
              </div>
              <StatusBadge status={statusKey(a.kind)} label={statusLabel(a.kind, t)} />
            </div>
          ))}
        </div>
      )}
      <Tabs defaultValue="stock">
        <TabsList className="mb-4">
          <TabsTrigger value="stock">
            <Boxes className="size-4" />
            {t("Stock", "المخزون")}
          </TabsTrigger>
          <TabsTrigger value="moves">
            <History className="size-4" />
            {t("Movements", "الحركات")}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="stock">
          <SearchInput
            value={q}
            onChange={setQ}
            placeholder={t("Search items…", "ابحث عن صنف…")}
            className="mb-4 sm:max-w-xs"
          />
          <QueryState
            isLoading={itemsQ.isLoading || stockQ.isLoading}
            error={itemsQ.error ?? stockQ.error}
            refetch={() => {
              void itemsQ.refetch();
              void stockQ.refetch();
            }}
          >
            {items.length === 0 ? (
              <EmptyState icon={Package} title={t("No inventory items", "لا توجد أصناف مخزون")} />
            ) : (
              <div className="surface-card overflow-x-auto">
                <table className="w-full min-w-[760px] text-sm">
                  <thead className="bg-tint text-xs text-muted-foreground">
                    <tr>
                      <th className="p-3 text-start">{t("Item", "الصنف")}</th>
                      <th className="p-3 text-start">{t("On hand", "الرصيد")}</th>
                      <th className="p-3 text-start">{t("Reorder at", "حد الطلب")}</th>
                      <th className="p-3 text-start">{t("Next expiry", "أقرب انتهاء")}</th>
                      <th className="p-3 text-start">{t("Status", "الحالة")}</th>
                      <th className="p-3 text-end">{t("Actions", "إجراءات")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((i) => {
                      const s = stock.get(i.id);
                      const lvl = n(s?.remainingQuantity);
                      const low = lvl <= n(i.lowStockThreshold);
                      const pctFill = Math.min(
                        100,
                        (lvl / Math.max(n(i.lowStockThreshold) * 3, 0.01)) * 100,
                      );
                      const active = statusKey(i.status) === "active";
                      return (
                        <tr
                          key={i.id}
                          className={cn(
                            "border-t transition-colors hover:bg-muted/50",
                            !active && "opacity-60",
                          )}
                        >
                          <td className="p-3">
                            <button
                              onClick={() => setDetail(i)}
                              className="text-start font-semibold hover:underline"
                            >
                              {i.name}
                            </button>
                            {!active && <StatusBadge status="inactive" className="ms-2" />}
                          </td>
                          <td className="p-3">
                            <p className="num font-bold">
                              {num(lvl, 2)}{" "}
                              <span className="text-xs font-normal text-muted-foreground">
                                {i.unit}
                              </span>
                            </p>
                            <div className="mt-1 h-1.5 w-24 overflow-hidden rounded-full bg-muted">
                              <div
                                className={cn(
                                  "h-full rounded-full transition-all duration-700",
                                  low ? "bg-warning" : "bg-success",
                                )}
                                style={{ width: `${pctFill}%` }}
                              />
                            </div>
                          </td>
                          <td className="num p-3">
                            {num(n(i.lowStockThreshold), 2)} {i.unit}
                          </td>
                          <td className="p-3 text-xs">
                            {s?.nearestExpiryDate ? date(s.nearestExpiryDate) : "—"}
                          </td>
                          <td className="p-3">
                            <StatusBadge status={low ? "low" : "ok"} />
                          </td>
                          <td className="p-3">
                            <div className="flex justify-end gap-1">
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={!b}
                                onClick={() => setAction({ kind: "receive", item: i })}
                              >
                                <ArrowDownToLine />
                                {t("Receive", "استلام")}
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                disabled={!b}
                                onClick={() => setAction({ kind: "Waste", item: i })}
                              >
                                <ClipboardMinus />
                                {t("Record", "تسجيل")}
                              </Button>
                              <Button
                                size="icon-sm"
                                variant="ghost"
                                onClick={() => setEdit({ i, isNew: false })}
                                aria-label={t("Edit", "تعديل")}
                              >
                                <Pencil />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </QueryState>
        </TabsContent>
        <TabsContent value="moves">
          <Movements branchId={b} items={itemsQ.data ?? []} />
        </TabsContent>
      </Tabs>
      <MovementDialog action={action} branchId={b} onClose={() => setAction(null)} />
      <ItemDialog edit={edit} onClose={() => setEdit(null)} />
      <Sheet open={!!detail} onOpenChange={(o) => !o && setDetail(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">
          {detail && <ItemDetail item={detail} branchId={b} />}
        </SheetContent>
      </Sheet>
    </>
  );
}

function ItemDetail({ item, branchId }: { item: Item; branchId: string }) {
  const { t, num, date, relative } = useI18n();
  const batchesQ = useTQuery<Batch[]>(
    ["owner", "inventory-batches", branchId, item.id],
    () => listAll<Batch>(`/inventory/branches/${branchId}/batches`, { ItemId: item.id }),
    { enabled: !!branchId },
  );
  const movesQ = useTQuery<Movement[]>(
    ["owner", "inventory-movements", branchId, item.id],
    () => listAll<Movement>("/inventory/movements", { BranchId: branchId, ItemId: item.id }),
    { enabled: !!branchId },
  );
  const batches = (batchesQ.data ?? [])
    .slice()
    .sort((a, b2) => (a.expiryDate ?? "9999").localeCompare(b2.expiryDate ?? "9999"));
  const moves = (movesQ.data ?? [])
    .slice()
    .sort((a, b2) => b2.createdAt.localeCompare(a.createdAt))
    .slice(0, 15);
  const onHand = batches.reduce((sum, x) => sum + n(x.remainingQuantity), 0);
  return (
    <>
      <SheetHeader className="text-start">
        <SheetTitle>{item.name}</SheetTitle>
      </SheetHeader>
      <p className="num mt-2 text-3xl font-bold">
        {num(onHand, 2)}{" "}
        <span className="text-base font-normal text-muted-foreground">{item.unit}</span>
      </p>
      <p className="mb-2 mt-6 font-bold">
        {t("Batches (used first-expiring first)", "الدفعات (الأقرب انتهاءً يُستخدم أولًا)")}
      </p>
      <QueryState isLoading={batchesQ.isLoading} error={batchesQ.error} rows={2}>
        {batches.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {t("No batches yet.", "لا توجد دفعات بعد.")}
          </p>
        ) : (
          <ul className="space-y-2">
            {batches.map((bt) => {
              const days = bt.expiryDate
                ? Math.ceil((new Date(bt.expiryDate).getTime() - Date.now()) / DAY)
                : null;
              return (
                <li
                  key={bt.id}
                  className="flex items-center justify-between gap-2 rounded-xl border p-3 text-sm"
                >
                  <div>
                    <p className="num font-semibold">
                      {num(n(bt.remainingQuantity), 2)} / {num(n(bt.receivedQuantity), 2)}{" "}
                      {item.unit}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {t("Received", "استُلم")} {date(bt.receivedDate)}
                    </p>
                  </div>
                  <span
                    className={cn(
                      "text-xs font-semibold",
                      days !== null && days < 0
                        ? "text-destructive"
                        : days !== null && days <= n(item.nearExpiryDays)
                          ? "text-warning"
                          : "text-muted-foreground",
                    )}
                  >
                    {bt.expiryDate ? date(bt.expiryDate) : t("No expiry", "بدون انتهاء")}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </QueryState>
      <p className="mb-2 mt-6 font-bold">{t("Recent movements", "أحدث الحركات")}</p>
      <ul className="space-y-2">
        {moves.map((m) => (
          <li key={m.id} className="flex items-center gap-2 rounded-xl border p-3 text-sm">
            <StatusBadge status={statusKey(m.type)} label={statusLabel(m.type, t)} />
            <span className="num font-semibold">
              {num(n(m.quantity), 2)} {item.unit}
            </span>
            <span className="flex-1 truncate text-xs text-muted-foreground">{m.reason}</span>
            <span className="text-xs text-muted-foreground">{relative(m.createdAt)}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

function Movements({ branchId, items }: { branchId: string; items: Item[] }) {
  const { t, num, dateTime } = useI18n();
  const [type, setType] = useState("all");
  const [page, setPage] = useState(1);
  const q = useTQuery<Movement[]>(
    ["owner", "inventory-movements", branchId, type],
    () =>
      listAll<Movement>("/inventory/movements", {
        BranchId: branchId,
        ...(type !== "all" ? { Type: type } : {}),
      }),
    { enabled: !!branchId },
  );
  const rows = (q.data ?? []).slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const { rows: pageRows, pages, page: p } = usePaged(rows, page, 12);
  const itemName = (id: string) => items.find((i) => i.id === id);
  return (
    <div className="surface-card p-4 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <p className="font-bold">{t("Stock movements", "حركات المخزون")}</p>
        <Select
          value={type}
          onValueChange={(v) => {
            setType(v);
            setPage(1);
          }}
        >
          <SelectTrigger className="w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("All types", "كل الأنواع")}</SelectItem>
            {["Receive", "Consume", "Waste", "Adjust"].map((x) => (
              <SelectItem key={x} value={x}>
                {statusLabel(x, t)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <QueryState isLoading={q.isLoading} error={q.error} refetch={() => void q.refetch()} rows={2}>
        {rows.length === 0 ? (
          <EmptyState icon={History} title={t("No movements yet", "لا توجد حركات بعد")} />
        ) : (
          <ul className="divide-y divide-border">
            {pageRows.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
                <StatusBadge status={statusKey(m.type)} label={statusLabel(m.type, t)} />
                <span className="font-semibold">{itemName(m.itemId)?.name ?? "—"}</span>
                <span className="num">
                  {num(n(m.quantity), 2)} {itemName(m.itemId)?.unit}
                </span>
                <span className="flex-1 text-xs text-muted-foreground">{m.reason}</span>
                <span className="num text-xs text-muted-foreground">{dateTime(m.createdAt)}</span>
              </li>
            ))}
          </ul>
        )}
      </QueryState>
      <Pager page={p} pages={pages} total={rows.length} onPage={setPage} />
    </div>
  );
}

function MovementDialog({
  action,
  branchId,
  onClose,
}: {
  action: Action;
  branchId: string;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const [kind, setKind] = useState<string>("Waste");
  const [qty, setQty] = useState("");
  const [expiry, setExpiry] = useState("");
  const [expiryErr, setExpiryErr] = useState("");
  const [reason, setReason] = useState("");
  const [err, setErr] = useState("");
  useEffect(() => {
    if (action) {
      setKind(action.kind === "receive" ? "receive" : action.kind);
      setQty("");
      setExpiry("");
      setExpiryErr("");
      setReason("");
      setErr("");
    }
  }, [action]);
  const save = useTMutation(
    () =>
      kind === "receive"
        ? tpost(
            `/inventory/branches/${branchId}/batches`,
            {
              itemId: action!.item.id,
              receivedQuantity: Number(qty),
              receivedDate: ymd(Date.now()),
              expiryDate: expiry || null,
            },
            idemHeaders(),
          )
        : tpost(
            `/branches/${branchId}/inventory/movements`,
            {
              itemId: action!.item.id,
              batchId: null,
              type: kind,
              quantity: Number(qty),
              reason: reason || null,
            },
            idemHeaders(),
          ),
    {
      invalidate: invalidateInv,
      success:
        kind === "receive"
          ? t("Stock received — new batch added", "تم الاستلام — أضيفت دفعة جديدة")
          : t("Movement recorded", "تم تسجيل الحركة"),
    },
  );
  const onSave = () => {
    const v = Number(qty);
    if (kind === "Adjust" ? !v : !(v > 0)) {
      setErr(
        kind === "Adjust"
          ? t(
              "Enter a non-zero amount (use − to reduce).",
              "أدخل كمية غير صفرية (استخدم − للتقليل).",
            )
          : t("Enter a quantity greater than zero.", "أدخل كمية أكبر من صفر."),
      );
      return;
    }
    if ((kind === "Waste" || kind === "Adjust") && !reason.trim()) {
      setErr(t("A reason is required.", "السبب مطلوب."));
      return;
    }
    if (kind === "receive" && action?.item.tracksExpiry && !expiry) {
      setExpiryErr(t("An expiry date is required for this item.", "تاريخ الانتهاء مطلوب لهذا الصنف."));
      return;
    }
    if (kind === "receive" && expiry && expiry < ymd(Date.now())) {
      setExpiryErr(t("Expiry date is in the past.", "تاريخ الانتهاء في الماضي."));
      return;
    }
    setExpiryErr("");
    setErr("");
    save.mutate(undefined, { onSuccess: onClose });
  };
  return (
    <Dialog open={!!action} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="rounded-2xl">
        <DialogHeader className="text-start">
          <DialogTitle>{action?.item.name}</DialogTitle>
          <DialogDescription>
            {t("Record a stock movement for this branch.", "سجّل حركة مخزون لهذا الفرع.")}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <Field label={t("Movement type", "نوع الحركة")}>
            <Select value={kind} onValueChange={setKind}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="receive">{t("Receive", "استلام")}</SelectItem>
                <SelectItem value="Consume">{t("Consume", "استهلاك")}</SelectItem>
                <SelectItem value="Waste">{t("Waste", "هدر")}</SelectItem>
                <SelectItem value="Adjust">{t("Adjust", "تسوية")}</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field
            label={`${t("Quantity", "الكمية")} (${action?.item.unit ?? ""})`}
            required
            error={err}
            hint={
              kind === "Adjust"
                ? t(
                    "Positive adds, negative removes (stock count correction).",
                    "الموجب يضيف والسالب يخصم (تصحيح جرد).",
                  )
                : undefined
            }
          >
            <Input type="number" value={qty} onChange={(e) => setQty(e.target.value)} />
          </Field>
          {kind === "receive" && action?.item.tracksExpiry && (
            <Field
              label={t("Expiry date", "تاريخ الانتهاء")}
              required
              error={expiryErr}
            >
              <Input type="date" value={expiry} onChange={(e) => { setExpiry(e.target.value); setExpiryErr(""); }} />
            </Field>
          )}
          {kind !== "receive" && (
            <Field label={t("Reason", "السبب")} required={kind !== "Consume"}>
              <Input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={t("e.g. Spilled, expired", "مثال: انسكب، انتهت صلاحيته")}
              />
            </Field>
          )}
        </div>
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

function ItemDialog({
  edit,
  onClose,
}: {
  edit: { i: Partial<Item>; isNew: boolean } | null;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const [i, setI] = useState<Partial<Item> | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    if (edit) {
      setI(edit.i);
      setErr("");
    }
  }, [edit]);
  const save = useTMutation(
    () => {
      const body = {
        name: i!.name?.trim(),
        unit: i!.unit?.trim(),
        lowStockThreshold: n(i!.lowStockThreshold),
        tracksExpiry: !!i!.tracksExpiry,
        nearExpiryDays: n(i!.nearExpiryDays),
      };
      return edit?.isNew
        ? tpost("/inventory", body)
        : tput(`/inventory/${i!.id}`, { ...body, concurrencyToken: i!.concurrencyToken });
    },
    { invalidate: invalidateInv, success: t("Item saved", "تم الحفظ") },
  );
  const lifecycle = useTMutation(
    (action: "deactivate" | "reactivate") =>
      tpost(`/inventory/${i!.id}/${action}`, { concurrencyToken: i!.concurrencyToken }),
    { invalidate: invalidateInv, success: t("Item updated", "تم تحديث الصنف") },
  );
  return (
    <Dialog open={!!edit} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="rounded-2xl">
        <DialogHeader className="text-start">
          <DialogTitle>
            {edit?.isNew ? t("Add inventory item", "إضافة صنف مخزون") : t("Edit item", "تعديل صنف")}
          </DialogTitle>
        </DialogHeader>
        {i && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("Name", "الاسم")} required error={err} className="sm:col-span-2">
              <Input value={i.name ?? ""} onChange={(e) => setI({ ...i, name: e.target.value })} />
            </Field>
            <Field label={t("Unit", "الوحدة")}>
              <Input
                value={i.unit ?? ""}
                onChange={(e) => setI({ ...i, unit: e.target.value })}
                placeholder="kg / L / pcs"
              />
            </Field>
            <Field label={t("Low-stock threshold", "حد نقص المخزون")}>
              <Input
                type="number"
                min={0}
                value={n(i.lowStockThreshold)}
                onChange={(e) => setI({ ...i, lowStockThreshold: Number(e.target.value) })}
              />
            </Field>
            <label className="flex items-center justify-between rounded-xl border p-3">
              <span className="text-sm">{t("Tracks expiry", "يتتبع الصلاحية")}</span>
              <Switch
                checked={!!i.tracksExpiry}
                onCheckedChange={(v) => setI({ ...i, tracksExpiry: v })}
              />
            </label>
            <Field label={t("Near-expiry warning (days)", "تنبيه قرب الانتهاء (أيام)")}>
              <Input
                type="number"
                min={0}
                value={n(i.nearExpiryDays)}
                onChange={(e) => setI({ ...i, nearExpiryDays: Number(e.target.value) })}
              />
            </Field>
            {!edit?.isNew && (
              <label className="flex items-center justify-between rounded-xl border p-3 sm:col-span-2">
                <span className="text-sm">{t("Active", "مفعّل")}</span>
                <Switch
                  checked={statusKey(i.status) === "active"}
                  disabled={lifecycle.isPending}
                  onCheckedChange={(v) => {
                    setI({ ...i, status: v ? "Active" : "Inactive" });
                    lifecycle.mutate(v ? "reactivate" : "deactivate");
                  }}
                />
              </label>
            )}
          </div>
        )}
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose}>
            {t("Cancel", "إلغاء")}
          </Button>
          <Button
            disabled={save.isPending}
            onClick={() => {
              if (!i?.name?.trim()) {
                setErr(t("Name is required.", "الاسم مطلوب."));
                return;
              }
              if (n(i.lowStockThreshold) < 0) {
                setErr(t("Threshold can't be negative.", "الحد لا يكون سالبًا."));
                return;
              }
              save.mutate(undefined, { onSuccess: onClose });
            }}
          >
            {t("Save", "حفظ")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
