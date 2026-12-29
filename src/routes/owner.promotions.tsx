import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  ArrowDown,
  ArrowUp,
  ImagePlus,
  Megaphone,
  Pencil,
  Plus,
  Trash2,
  Undo2,
} from "lucide-react";
import { PageHeader, Section } from "@/components/app/PageHeader";
import { Field } from "@/components/app/Field";
import { StatusBadge } from "@/components/app/StatusBadge";
import { EmptyState } from "@/components/app/EmptyState";
import { QueryState } from "@/components/owner/QueryState";
import { useOwnerScope } from "@/components/owner/scope";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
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
import { tapi, tapiBlob } from "@/lib/api/client";
import {
  listAll,
  n,
  statusKey,
  statusLabel,
  tget,
  tpost,
  tput,
  useTMutation,
  useTQuery,
  type Num,
} from "@/components/owner/api";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/owner/promotions")({ component: PromotionsPage });

interface Banner {
  id: string;
  title: string;
  text: string;
  imageMediaKey: string;
  startsAt?: string | null;
  endsAt?: string | null;
  sortOrder: Num;
  status: string;
  concurrencyToken: string;
}
interface RefundItem {
  id: string;
  billId: string;
  paymentId: string;
  branchId: string;
  publicReference: string;
  status: string;
  reason: string;
  claimedAmount: Num;
  guestDisplayName?: string | null;
  assignedUserId?: string | null;
  createdAt: string;
  updatedAt: string;
}
interface RefundDetail extends RefundItem {
  orderId?: string | null;
  details?: string | null;
  resolutionNote?: string | null;
  decidedAt?: string | null;
  events: {
    id: string;
    kind: string;
    fromStatus?: string | null;
    toStatus?: string | null;
    actorKind: string;
    note?: string | null;
    occurredAt: string;
  }[];
  attachments: { id: string; contentType: string; sizeBytes: Num; createdAt: string }[];
}
const invalidateBanners = [["owner", "promo-banners"]];
const invalidateRefunds = [
  ["owner", "refund-requests"],
  ["owner", "refund-request"],
];

function PromotionsPage() {
  const { t } = useI18n();
  return (
    <>
      <PageHeader
        title={t("Promotions & refunds", "العروض والاسترداد")}
        description={t(
          "Promo banners shown to guests, and guest refund requests to review.",
          "بانرات العروض المعروضة للضيوف، وطلبات استرداد الضيوف للمراجعة.",
        )}
      />
      <Tabs defaultValue="banners">
        <TabsList className="mb-4">
          <TabsTrigger value="banners">
            <Megaphone className="size-4" />
            {t("Promo banners", "بانرات العروض")}
          </TabsTrigger>
          <TabsTrigger value="refunds">
            <Undo2 className="size-4" />
            {t("Refund requests", "طلبات الاسترداد")}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="banners">
          <Banners />
        </TabsContent>
        <TabsContent value="refunds">
          <Refunds />
        </TabsContent>
      </Tabs>
    </>
  );
}

function Banners() {
  const { t, date } = useI18n();
  const bannersQ = useTQuery<Banner[]>(["owner", "promo-banners"], () =>
    listAll<Banner>("/promotions/banners"),
  );
  const banners = (bannersQ.data ?? []).slice().sort((a, b) => n(a.sortOrder) - n(b.sortOrder));
  const [edit, setEdit] = useState<{ b: Partial<Banner>; isNew: boolean } | null>(null);
  const lifecycle = useTMutation(
    ({ b, action }: { b: Banner; action: "deactivate" | "reactivate" }) =>
      tpost(`/promotions/banners/${b.id}/${action}`, { concurrencyToken: b.concurrencyToken }),
    { invalidate: invalidateBanners, success: t("Banner updated", "تم تحديث البانر") },
  );
  const reorder = useTMutation(
    (ids: string[]) => tput("/promotions/banners/order", { orderedIds: ids }),
    { invalidate: invalidateBanners, success: t("Banner order saved", "تم حفظ ترتيب البانرات") },
  );
  const move = (idx: number, dir: -1 | 1) => {
    const ids = banners.map((b) => b.id);
    const j = idx + dir;
    if (j < 0 || j >= ids.length) return;
    [ids[idx], ids[j]] = [ids[j]!, ids[idx]!];
    reorder.mutate(ids);
  };
  return (
    <Section
      title={t("Promo banners", "بانرات العروض")}
      description={t("Shown in the guest menu in this order.", "تظهر في قائمة الضيف بهذا الترتيب.")}
      actions={
        <Button
          size="sm"
          onClick={() =>
            setEdit({ b: { title: "", text: "", sortOrder: banners.length + 1 }, isNew: true })
          }
        >
          <Plus />
          {t("New banner", "بانر جديد")}
        </Button>
      }
    >
      <QueryState
        isLoading={bannersQ.isLoading}
        error={bannersQ.error}
        refetch={() => void bannersQ.refetch()}
        rows={2}
      >
        {banners.length === 0 ? (
          <EmptyState
            icon={Megaphone}
            title={t("No promo banners yet", "لا بانرات عروض بعد")}
            description={t(
              "Create a banner to promote offers in the guest menu.",
              "أنشئ بانرًا للترويج للعروض في قائمة الضيف.",
            )}
          />
        ) : (
          <ul className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
            {banners.map((b, i) => {
              const active = statusKey(b.status) === "active";
              return (
                <li
                  key={b.id}
                  className={cn(
                    "row-in overflow-hidden rounded-2xl border",
                    !active && "opacity-70",
                  )}
                  style={{ animationDelay: `${i * 40}ms` }}
                >
                  <div className="grid h-28 place-items-center bg-espresso-gradient text-on-dark">
                    <Megaphone className="size-8 opacity-70" />
                  </div>
                  <div className="space-y-2 p-4 text-sm">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-bold">{b.title}</p>
                      <StatusBadge status={statusKey(b.status)} label={statusLabel(b.status, t)} />
                    </div>
                    <p className="text-muted-foreground">{b.text}</p>
                    {(b.startsAt || b.endsAt) && (
                      <p className="num text-xs text-muted-foreground">
                        {b.startsAt ? date(b.startsAt) : "…"} – {b.endsAt ? date(b.endsAt) : "…"}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-1 pt-1">
                      <label className="me-2 flex items-center gap-1.5 text-xs font-semibold">
                        <Switch
                          className="scale-75"
                          checked={active}
                          disabled={lifecycle.isPending}
                          onCheckedChange={(v) =>
                            lifecycle.mutate({ b, action: v ? "reactivate" : "deactivate" })
                          }
                        />
                        {t("Active", "مفعّل")}
                      </label>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        disabled={i === 0 || reorder.isPending}
                        onClick={() => move(i, -1)}
                        aria-label={t("Move up", "تحريك لأعلى")}
                      >
                        <ArrowUp />
                      </Button>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        disabled={i === banners.length - 1 || reorder.isPending}
                        onClick={() => move(i, 1)}
                        aria-label={t("Move down", "تحريك لأسفل")}
                      >
                        <ArrowDown />
                      </Button>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        className="ms-auto"
                        onClick={() => setEdit({ b, isNew: false })}
                        aria-label={t("Edit", "تعديل")}
                      >
                        <Pencil />
                      </Button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </QueryState>
      <BannerDialog edit={edit} onClose={() => setEdit(null)} />
    </Section>
  );
}

function BannerDialog({
  edit,
  onClose,
}: {
  edit: { b: Partial<Banner>; isNew: boolean } | null;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const [b, setB] = useState<Partial<Banner> | null>(null);
  const [image, setImage] = useState<File | null>(null);
  const [imageErr, setImageErr] = useState("");
  const [err, setErr] = useState("");
  useEffect(() => {
    if (edit) {
      setB(edit.b);
      setImage(null);
      setImageErr("");
      setErr("");
    }
  }, [edit]);
  const save = useTMutation(
    () => {
      if (edit?.isNew) {
        const fd = new FormData();
        fd.append("Title", b!.title?.trim() ?? "");
        fd.append("Text", b!.text?.trim() ?? "");
        if (b!.startsAt) fd.append("StartsAt", new Date(b!.startsAt).toISOString());
        if (b!.endsAt) fd.append("EndsAt", new Date(b!.endsAt).toISOString());
        fd.append("SortOrder", String(n(b!.sortOrder)));
        if (image) fd.append("Image", image);
        return tapi("/promotions/banners", { method: "POST", body: fd });
      }
      return tput(`/promotions/banners/${b!.id}`, {
        title: b!.title?.trim(),
        text: b!.text?.trim(),
        startsAt: b!.startsAt ? new Date(b!.startsAt).toISOString() : null,
        endsAt: b!.endsAt ? new Date(b!.endsAt).toISOString() : null,
        concurrencyToken: b!.concurrencyToken,
      });
    },
    { invalidate: invalidateBanners, success: t("Banner saved", "تم حفظ البانر") },
  );
  const dateVal = (v?: string | null) => (v ? v.slice(0, 10) : "");
  return (
    <Dialog open={!!edit} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="rounded-2xl">
        <DialogHeader className="text-start">
          <DialogTitle>
            {edit?.isNew ? t("New banner", "بانر جديد") : t("Edit banner", "تعديل البانر")}
          </DialogTitle>
        </DialogHeader>
        {b && (
          <div className="space-y-4">
            <Field label={t("Title", "العنوان")} required error={err}>
              <Input
                value={b.title ?? ""}
                onChange={(e) => setB({ ...b, title: e.target.value })}
              />
            </Field>
            <Field label={t("Text", "النص")}>
              <Textarea
                rows={2}
                value={b.text ?? ""}
                onChange={(e) => setB({ ...b, text: e.target.value })}
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t("Starts", "يبدأ")}>
                <Input
                  type="date"
                  value={dateVal(b.startsAt)}
                  onChange={(e) => setB({ ...b, startsAt: e.target.value || null })}
                />
              </Field>
              <Field label={t("Ends", "ينتهي")}>
                <Input
                  type="date"
                  value={dateVal(b.endsAt)}
                  onChange={(e) => setB({ ...b, endsAt: e.target.value || null })}
                />
              </Field>
            </div>
            {edit?.isNew && (
              <Field label={t("Image", "الصورة")} required error={imageErr} hint="JPG / PNG / WebP">
                <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-dashed p-3 text-sm text-muted-foreground hover:border-secondary">
                  <ImagePlus className="size-4" />
                  {image ? image.name : t("Choose an image", "اختر صورة")}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f && f.size > 5 * 1024 * 1024) {
                        setImage(null);
                        e.target.value = "";
                        setImageErr(t("Image must be at most 5 MB.", "حجم الصورة يجب ألا يتجاوز 5 ميجا."));
                        return;
                      }
                      setImageErr("");
                      setImage(f ?? null);
                    }}
                  />
                </label>
              </Field>
            )}
            {!edit?.isNew && (
              <p className="text-xs text-muted-foreground">
                {t(
                  "Banner image can't be changed after creation in the current backend.",
                  "لا يمكن تغيير صورة البانر بعد الإنشاء في الباك إند الحالي.",
                )}
              </p>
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
              if (!b?.title?.trim()) {
                setErr(t("Title is required.", "العنوان مطلوب."));
                return;
              }
              if (edit?.isNew && !image) {
                setImageErr(t("A banner image is required.", "صورة البانر مطلوبة."));
                return;
              }
              setErr("");
              setImageErr("");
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

function Refunds() {
  const { t, money, dateTime } = useI18n();
  const { branches, branchId } = useOwnerScope();
  const [status, setStatus] = useState("all");
  const [open, setOpen] = useState<RefundItem | null>(null);
  const refundsQ = useTQuery<RefundItem[]>(
    ["owner", "refund-requests", branchId ?? "all", status],
    () =>
      listAll<RefundItem>("/refund-requests", {
        ...(branchId ? { BranchId: branchId } : {}),
        ...(status !== "all" ? { Status: status } : {}),
      }),
    { refetchInterval: 30_000 },
  );
  const rows = (refundsQ.data ?? []).slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return (
    <Section
      title={t("Refund requests", "طلبات الاسترداد")}
      description={t(
        "Guest refund requests against confirmed payments.",
        "طلبات استرداد الضيوف مقابل مدفوعات مؤكدة.",
      )}
      actions={
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("All statuses", "كل الحالات")}</SelectItem>
            {["Open", "InReview", "Approved", "Rejected"].map((s) => (
              <SelectItem key={s} value={s}>
                {statusLabel(s, t)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      }
    >
      <QueryState
        isLoading={refundsQ.isLoading}
        error={refundsQ.error}
        refetch={() => void refundsQ.refetch()}
        rows={2}
      >
        {rows.length === 0 ? (
          <EmptyState icon={Undo2} title={t("No refund requests", "لا توجد طلبات استرداد")} />
        ) : (
          <ul className="divide-y divide-border">
            {rows.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
                <span className="num font-mono text-xs" dir="ltr">
                  {r.publicReference}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{r.reason}</span>
                  <span className="text-xs text-muted-foreground">
                    {r.guestDisplayName ?? t("Guest", "ضيف")} ·{" "}
                    {branches.find((b) => b.id === r.branchId)?.name} ·{" "}
                    <span className="num">{dateTime(r.createdAt)}</span>
                  </span>
                </span>
                <span className="num font-bold">{money(n(r.claimedAmount))}</span>
                <StatusBadge status={statusKey(r.status)} label={statusLabel(r.status, t)} />
                <Button size="sm" variant="outline" onClick={() => setOpen(r)}>
                  {t("Review", "مراجعة")}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </QueryState>
      <RefundDialog item={open} onClose={() => setOpen(null)} />
    </Section>
  );
}

function RefundDialog({ item, onClose }: { item: RefundItem | null; onClose: () => void }) {
  const { t, money, dateTime } = useI18n();
  const [note, setNote] = useState("");
  const [assignee, setAssignee] = useState("");
  const detailQ = useTQuery<RefundDetail>(
    ["owner", "refund-request", item?.id],
    tget(`/refund-requests/${item?.id}`),
    { enabled: !!item },
  );
  const staffQ = useTQuery<{ id: string; fullName: string }[]>(
    ["owner", "staff", "all"],
    () => listAll("/staff"),
    { enabled: !!item },
  );
  const changeStatus = useTMutation(
    (status: string) =>
      tpost(`/refund-requests/${item!.id}/status`, { status, note: note || null }),
    {
      invalidate: invalidateRefunds,
      success: t("Refund request updated", "تم تحديث طلب الاسترداد"),
    },
  );
  const assign = useTMutation(
    () => tpost(`/refund-requests/${item!.id}/assign`, { assignedUserId: assignee }),
    {
      invalidate: invalidateRefunds,
      success: t("Refund request assigned", "تم إسناد طلب الاسترداد"),
    },
  );
  const d = detailQ.data;
  return (
    <Dialog
      open={!!item}
      onOpenChange={(o) => {
        if (!o) {
          onClose();
          setNote("");
          setAssignee("");
        }
      }}
    >
      <DialogContent className="max-h-[92vh] overflow-y-auto rounded-2xl sm:max-w-lg">
        <DialogHeader className="text-start">
          <DialogTitle>
            {t("Refund request", "طلب استرداد")}{" "}
            <span className="num font-mono text-sm" dir="ltr">
              {item?.publicReference}
            </span>
          </DialogTitle>
          <DialogDescription>{item?.reason}</DialogDescription>
        </DialogHeader>
        <QueryState isLoading={detailQ.isLoading} error={detailQ.error} rows={2}>
          {d && (
            <div className="space-y-4 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={statusKey(d.status)} label={statusLabel(d.status, t)} />
                <span className="num font-bold">{money(n(d.claimedAmount))}</span>
                <span className="text-muted-foreground">
                  {d.guestDisplayName ?? t("Guest", "ضيف")} ·{" "}
                  <span className="num">{dateTime(d.createdAt)}</span>
                </span>
              </div>
              {d.details && <p className="rounded-xl bg-tint p-3">{d.details}</p>}
              {d.resolutionNote && (
                <p className="rounded-xl bg-muted p-3">
                  <span className="font-semibold">{t("Resolution: ", "القرار: ")}</span>
                  {d.resolutionNote}
                </p>
              )}
              {d.attachments.length > 0 && (
                <div>
                  <p className="mb-1 font-semibold">{t("Attachments", "المرفقات")}</p>
                  <ul className="space-y-1 text-muted-foreground">
                    {d.attachments.map((a) => (
                      <li key={a.id} className="flex items-center gap-2 text-xs">
                        <span className="num">
                          <span dir="ltr">{a.contentType} · {Math.round(n(a.sizeBytes) / 1024)} KB</span> · {dateTime(a.createdAt)}
                        </span>
                        <button type="button" className="font-semibold text-secondary hover:underline" onClick={async () => {
                          try {
                            const blob = await tapiBlob(`/refund-requests/${d.id}/attachments/${a.id}`);
                            window.open(URL.createObjectURL(blob), "_blank", "noopener");
                          } catch { /* attachment unavailable */ }
                        }}>{t("View", "عرض")}</button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {d.events.length > 0 && (
                <div>
                  <p className="mb-2 font-semibold">{t("Timeline", "المسار الزمني")}</p>
                  <ol className="space-y-2 border-s-2 border-border ps-4">
                    {d.events.map((e) => (
                      <li key={e.id} className="relative">
                        <span className="absolute -start-[23px] top-1.5 size-3 rounded-full border-2 border-card bg-secondary" />
                        <span className="font-semibold">{e.kind}</span>
                        {e.toStatus && (
                          <>
                            {" "}
                            ·{" "}
                            <StatusBadge
                              status={statusKey(e.toStatus)}
                              label={statusLabel(e.toStatus, t)}
                            />
                          </>
                        )}
                        <span className="num ms-1 text-xs text-muted-foreground">
                          {dateTime(e.occurredAt)}
                        </span>
                        {e.note && <p className="text-muted-foreground">{e.note}</p>}
                      </li>
                    ))}
                  </ol>
                </div>
              )}
              <Field label={t("Assign to", "إسناد إلى")}>
                <span className="flex gap-2">
                  <Select value={assignee} onValueChange={setAssignee}>
                    <SelectTrigger className="flex-1">
                      <SelectValue placeholder={t("Choose staff…", "اختر موظفًا…")} />
                    </SelectTrigger>
                    <SelectContent>
                      {(staffQ.data ?? []).map((s) => (
                        <SelectItem key={s.id} value={s.id}>
                          {s.fullName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button
                    variant="outline"
                    disabled={!assignee || assign.isPending}
                    onClick={() => assign.mutate(undefined)}
                  >
                    {t("Assign", "إسناد")}
                  </Button>
                </span>
              </Field>
              <Field label={t("Resolution note", "ملاحظة القرار")}>
                <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
              </Field>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  disabled={changeStatus.isPending}
                  onClick={() => changeStatus.mutate("InReview")}
                >
                  {t("Mark in review", "تعليم قيد المراجعة")}
                </Button>
                <Button
                  variant="success"
                  disabled={changeStatus.isPending}
                  onClick={() => changeStatus.mutate("Approved", { onSuccess: onClose })}
                >
                  {t("Approve refund", "اعتماد الاسترداد")}
                </Button>
                <Button
                  variant="destructive"
                  disabled={changeStatus.isPending}
                  onClick={() => changeStatus.mutate("Rejected", { onSuccess: onClose })}
                >
                  {t("Reject", "رفض")}
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                {t(
                  "Approving records the decision; the money itself is returned manually for now.",
                  "الاعتماد يسجّل القرار؛ والمبلغ نفسه يُرد يدويًا حاليًا.",
                )}
              </p>
            </div>
          )}
        </QueryState>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t("Close", "إغلاق")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
