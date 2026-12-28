import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  ArrowLeft,
  CheckCircle2,
  FileImage,
  Loader2,
  Plus,
  ScanText,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeader, Section } from "@/components/app/PageHeader";
import { StatusBadge } from "@/components/app/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/lib/i18n";
import { tapi } from "@/lib/api/client";
import {
  listAll,
  n,
  statusKey,
  statusLabel,
  idemHeaders,
  tget,
  tpost,
  tput,
  useTMutation,
  useTQuery,
  type Num,
} from "@/components/owner/api";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/owner/menu/import")({ component: ImportPage });

interface ImportSession {
  id: string;
  status: string;
  failureCode?: string | null;
  createdCategoryCount: Num;
  createdProductCount: Num;
  createdAt: string;
  updatedAt: string;
}
interface DraftItem {
  id: string;
  categoryName?: string | null;
  parentCategoryName?: string | null;
  productName?: string | null;
  sizeName?: string | null;
  price?: Num | null;
  status: string;
  validationErrors: string[];
}

function ImportPage() {
  const { t, dateTime } = useI18n();
  const nav = useNavigate();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [sessionId, setSessionId] = useState<string | null>(null);
  const sessionsQ = useTQuery<ImportSession[]>(["owner", "menu-imports"], () =>
    listAll<ImportSession>("/menu/imports"),
  );
  const sessionQ = useTQuery<ImportSession>(
    ["owner", "menu-import", sessionId],
    tget(`/menu/imports/${sessionId}`),
    { enabled: !!sessionId },
  );
  const itemsQ = useTQuery<DraftItem[]>(
    ["owner", "menu-import-items", sessionId],
    tget(`/menu/imports/${sessionId}/items`),
    { enabled: !!sessionId },
  );
  const session = sessionQ.data;
  const phase = !sessionId
    ? "upload"
    : (itemsQ.data?.length ?? 0) > 0 || statusKey(session?.status) === "extracted"
      ? "review"
      : "scanning";
  const invalidate = [
    ["owner", "menu-imports"],
    ["owner", "menu-import", sessionId],
    ["owner", "menu-import-items", sessionId],
  ];

  const pick = (f?: File) => {
    if (!f) return;
    if (!/^image\/(jpeg|png|webp)$/.test(f.type) && f.type !== "application/pdf") {
      toast.error(
        t(
          "Upload a JPG, PNG, WebP or PDF of your menu.",
          "ارفع صورة JPG أو PNG أو WebP أو PDF للقائمة.",
        ),
      );
      return;
    }
    if (f.size > 5 * 1024 * 1024) {
      toast.error(t("File must be under 5 MB.", "الملف يجب أن يكون أقل من 5 ميجا."));
      return;
    }
    setFile(f);
    setPreview(f.type.startsWith("image/") ? URL.createObjectURL(f) : "");
  };
  const upload = useTMutation(
    async () => {
      const fd = new FormData();
      fd.append("File", file!);
      const created = await tapi<ImportSession>("/menu/imports", { method: "POST", body: fd });
      setSessionId(created.id);
      return tpost<ImportSession>(`/menu/imports/${created.id}/extract`);
    },
    { invalidate: [["owner", "menu-imports"]] },
  );
  const extract = useTMutation(() => tpost(`/menu/imports/${sessionId}/extract`), { invalidate });
  const apply = useTMutation(
    () => tpost<ImportSession>(`/menu/imports/${sessionId}/apply`, undefined, idemHeaders()),
    {
      invalidate: [...invalidate, ["owner", "products"], ["owner", "categories"]],
    },
  );
  const discard = useTMutation(() => tpost(`/menu/imports/${sessionId}/discard`), {
    invalidate,
    success: t("Import discarded", "تم تجاهل الاستيراد"),
  });
  const busy = upload.isPending || extract.isPending;

  return (
    <>
      <Link
        to="/owner/menu"
        className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4 flip-rtl" />
        {t("Back to menu", "العودة للقائمة")}
      </Link>
      <PageHeader
        title={t("Import menu from a photo", "استيراد القائمة من صورة")}
        description={t(
          "We extract items into an editable draft. Nothing is published until you review and apply it.",
          "نستخرج الأصناف في مسودة قابلة للتعديل. لا يُنشر شيء حتى تراجعه وتطبّقه.",
        )}
      />
      <ol className="mb-6 flex flex-wrap gap-2 text-sm">
        {[t("Upload", "رفع"), t("Extract", "استخراج"), t("Review & confirm", "مراجعة وتأكيد")].map(
          (s, i) => {
            const idx = phase === "upload" ? 0 : phase === "scanning" ? 1 : 2;
            return (
              <li
                key={i}
                className={cn(
                  "flex items-center gap-2 rounded-full px-3 py-1.5",
                  i <= idx
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground",
                )}
              >
                <span className="num font-bold">{i + 1}</span>
                {s}
              </li>
            );
          },
        )}
      </ol>
      {phase !== "review" ? (
        <div className="surface-card mx-auto max-w-2xl p-6">
          <label
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              pick(e.dataTransfer.files[0]);
            }}
            className={cn(
              "flex cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed p-10 text-center transition-colors hover:border-secondary hover:bg-tint",
              busy && "pointer-events-none",
            )}
          >
            {preview ? (
              <img src={preview} alt="" className="max-h-56 rounded-xl object-contain" />
            ) : file ? (
              <FileImage className="size-12 text-secondary" />
            ) : (
              <Upload className="size-10 text-secondary" />
            )}
            <p className="font-semibold">
              {file
                ? file.name
                : t("Drop a menu photo or PDF here", "اسحب صورة أو PDF للقائمة هنا")}
            </p>
            <p className="text-xs text-muted-foreground">
              {t(
                "JPG, PNG, WebP or PDF · up to 5 MB · any language",
                "JPG أو PNG أو WebP أو PDF · حتى 5 ميجا · أي لغة",
              )}
            </p>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,application/pdf"
              className="sr-only"
              onChange={(e) => pick(e.target.files?.[0])}
            />
          </label>
          {session?.failureCode && (
            <p className="mt-4 rounded-xl bg-danger-soft p-3 text-sm text-destructive" role="alert">
              {t("Extraction failed", "فشل الاستخراج")}: {session.failureCode}
            </p>
          )}
          {busy ? (
            <div className="mt-6 flex items-center gap-2 text-sm font-semibold">
              <Loader2 className="size-4 animate-spin" />
              {t("Reading your menu…", "جارٍ قراءة القائمة…")}
            </div>
          ) : (
            <div className="mt-6 flex flex-wrap justify-end gap-2">
              {sessionId && (
                <Button variant="outline" onClick={() => extract.mutate(undefined)}>
                  <ScanText />
                  {t("Extract again", "استخراج مرة أخرى")}
                </Button>
              )}
              <Button disabled={!file} onClick={() => upload.mutate(undefined)}>
                <ScanText />
                {t("Extract items", "استخراج الأصناف")}
              </Button>
            </div>
          )}
        </div>
      ) : (
        <ReviewTable
          items={itemsQ.data ?? []}
          session={session}
          onApply={() =>
            apply.mutate(undefined, {
              onSuccess: (s) => {
                toast.success(
                  t(
                    `${n(s.createdProductCount)} products and ${n(s.createdCategoryCount)} categories created`,
                    `تم إنشاء ${n(s.createdProductCount)} صنف و${n(s.createdCategoryCount)} تصنيف`,
                  ),
                );
                nav({ to: "/owner/menu" });
              },
            })
          }
          applyPending={apply.isPending}
          onDiscard={() =>
            discard.mutate(undefined, {
              onSuccess: () => {
                setSessionId(null);
                setFile(null);
                setPreview("");
              },
            })
          }
          invalidate={invalidate}
          sessionId={sessionId!}
        />
      )}
      {(sessionsQ.data?.length ?? 0) > 0 && (
        <Section
          className="mx-auto mt-6 max-w-2xl"
          title={t("Previous imports", "عمليات استيراد سابقة")}
        >
          <ul className="divide-y divide-border">
            {sessionsQ.data!.slice(0, 8).map((s) => (
              <li key={s.id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
                <span className="num text-muted-foreground">{dateTime(s.createdAt)}</span>
                <StatusBadge status={statusKey(s.status)} label={statusLabel(s.status, t)} />
                <span className="num text-xs text-muted-foreground">
                  {n(s.createdProductCount)} {t("products", "صنف")} · {n(s.createdCategoryCount)}{" "}
                  {t("categories", "تصنيف")}
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  className="ms-auto"
                  onClick={() => setSessionId(s.id)}
                >
                  {t("Open", "فتح")}
                </Button>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}

function ReviewTable({
  items,
  session,
  sessionId,
  invalidate,
  onApply,
  applyPending,
  onDiscard,
}: {
  items: DraftItem[];
  session?: ImportSession;
  sessionId: string;
  invalidate: unknown[][];
  onApply: () => void;
  applyPending: boolean;
  onDiscard: () => void;
}) {
  const { t } = useI18n();
  const [drafts, setDrafts] = useState<Record<string, DraftItem>>({});
  const row = (item: DraftItem) => drafts[item.id] ?? item;
  const upd = (item: DraftItem, patch: Partial<DraftItem>) =>
    setDrafts((d) => ({ ...d, [item.id]: { ...row(item), ...patch } }));
  const saveRow = useTMutation(
    (item: DraftItem) => {
      const r = row(item);
      return tput(`/menu/imports/${sessionId}/items/${item.id}`, {
        categoryName: r.categoryName || null,
        parentCategoryName: r.parentCategoryName || null,
        productName: r.productName || null,
        sizeName: r.sizeName || null,
        price: r.price == null || r.price === "" ? null : Number(r.price),
      });
    },
    { invalidate },
  );
  // Deletion is disabled (no DELETE calls): rows stay until the import is
  // applied or discarded. Edit the row instead, or discard the whole import.
  const removeRow = {
    isPending: false,
    mutate: (_item: DraftItem) =>
      toast.info(
        t(
          "Rows can't be deleted — edit the row, or discard the whole import.",
          "لا يمكن حذف الصفوف — عدّل الصف أو تجاهل الاستيراد بالكامل.",
        ),
      ),
  };
  const invalid = items.some((i) => i.validationErrors.length > 0);
  return (
    <div className="surface-card p-4 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <p className="font-bold">
          {t(
            `${items.length} items extracted — review before saving`,
            `تم استخراج ${items.length} صنف — راجعها قبل الحفظ`,
          )}
        </p>
        {session && (
          <StatusBadge status={statusKey(session.status)} label={statusLabel(session.status, t)} />
        )}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[820px] text-sm">
          <thead>
            <tr className="text-start text-xs text-muted-foreground">
              <th className="p-2 text-start">{t("Product", "الصنف")}</th>
              <th className="p-2 text-start">{t("Category", "التصنيف")}</th>
              <th className="p-2 text-start">{t("Parent category", "التصنيف الرئيسي")}</th>
              <th className="p-2 text-start">{t("Size", "الحجم")}</th>
              <th className="p-2 text-start">{t("Price", "السعر")}</th>
              <th className="p-2 text-start">{t("Status", "الحالة")}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {items.map((item) => {
              const r = row(item);
              const bad = item.validationErrors.length > 0;
              return (
                <tr
                  key={item.id}
                  className={cn("row-in border-t align-top", bad && "bg-danger-soft")}
                >
                  <td className="p-2">
                    <Input
                      className="h-9"
                      value={r.productName ?? ""}
                      onChange={(e) => upd(item, { productName: e.target.value })}
                      onBlur={() => drafts[item.id] && saveRow.mutate(item)}
                    />
                  </td>
                  <td className="p-2">
                    <Input
                      className="h-9"
                      value={r.categoryName ?? ""}
                      onChange={(e) => upd(item, { categoryName: e.target.value })}
                      onBlur={() => drafts[item.id] && saveRow.mutate(item)}
                    />
                  </td>
                  <td className="p-2">
                    <Input
                      className="h-9"
                      value={r.parentCategoryName ?? ""}
                      onChange={(e) => upd(item, { parentCategoryName: e.target.value })}
                      onBlur={() => drafts[item.id] && saveRow.mutate(item)}
                    />
                  </td>
                  <td className="p-2">
                    <Input
                      className="h-9 w-28"
                      value={r.sizeName ?? ""}
                      onChange={(e) => upd(item, { sizeName: e.target.value })}
                      onBlur={() => drafts[item.id] && saveRow.mutate(item)}
                    />
                  </td>
                  <td className="p-2">
                    <Input
                      type="number"
                      className="h-9 w-24"
                      value={r.price ?? ""}
                      onChange={(e) => upd(item, { price: e.target.value })}
                      onBlur={() => drafts[item.id] && saveRow.mutate(item)}
                    />
                  </td>
                  <td className="p-2">
                    <StatusBadge
                      status={statusKey(item.status)}
                      label={statusLabel(item.status, t)}
                    />
                    {bad && (
                      <p className="mt-1 max-w-44 text-[11px] text-destructive">
                        {item.validationErrors.join(" · ")}
                      </p>
                    )}
                  </td>
                  <td className="p-2">
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      disabled={removeRow.isPending}
                      onClick={() => removeRow.mutate(item)}
                      aria-label={t("Remove row", "حذف الصف")}
                    >
                      <Trash2 />
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        {t(
          "Rows with validation errors are highlighted. Edits save when you leave a field. Applying creates the categories and products.",
          "الصفوف ذات الأخطاء مميزة. تُحفظ التعديلات عند مغادرة الحقل. التطبيق ينشئ التصنيفات والأصناف.",
        )}
      </p>
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <Button variant="outline" onClick={onDiscard}>
          {t("Discard import", "تجاهل الاستيراد")}
        </Button>
        <Button onClick={onApply} disabled={!items.length || invalid || applyPending}>
          <CheckCircle2 />
          {t("Apply import", "تطبيق الاستيراد")}
        </Button>
      </div>
      {invalid && (
        <p className="mt-2 text-end text-xs text-destructive">
          {t(
            "Fix or remove rows with errors before applying.",
            "صحح أو احذف الصفوف ذات الأخطاء قبل التطبيق.",
          )}
        </p>
      )}
    </div>
  );
}
