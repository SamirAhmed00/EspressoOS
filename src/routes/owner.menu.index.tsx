import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  FolderPlus,
  ImageOff,
  Pencil,
  Plus,
  ScanText,
  Trash2,
  UtensilsCrossed,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/app/PageHeader";
import { SearchInput } from "@/components/app/SearchInput";
import { EmptyState } from "@/components/app/EmptyState";
import { Field } from "@/components/app/Field";
import { ConfirmDialog } from "@/components/app/ConfirmDialog";
import {
  ProductEditor,
  type CategoryRow,
  type ProductDetail,
} from "@/components/owner/ProductEditor";
import { QueryState } from "@/components/owner/QueryState";
import { useOwnerScope } from "@/components/owner/scope";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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
  tpost,
  tput,
  useTMutation,
  useTQuery,
  type Num,
} from "@/components/owner/api";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/owner/menu/")({ component: MenuPage });

interface ProductListItem {
  id: string;
  name: string;
  kind: string;
  caffeine: boolean;
  categoryId: string;
  defaultSizePrice?: Num | null;
  status: string;
}
interface AvailabilityItem {
  productId: string;
  name: string;
  categoryId: string;
  available: boolean;
  reason?: string | null;
}

const flattenCats = (rows: CategoryRow[]): CategoryRow[] =>
  rows
    .flatMap((c) => [c, ...flattenCats(c.children ?? [])])
    .sort((a, b) => n(a.sortOrder) - n(b.sortOrder));

function MenuPage() {
  const { t, money, num } = useI18n();
  const { branches } = useOwnerScope();
  const catsQ = useTQuery<CategoryRow[]>(["owner", "categories"], () =>
    listAll<CategoryRow>("/menu/categories", { includeInactive: true }),
  );
  const productsQ = useTQuery<ProductListItem[]>(["owner", "products"], () =>
    listAll<ProductListItem>("/menu/products", { IncludeHiddenCategories: true }),
  );
  const availQ = useTQuery<Record<string, Record<string, boolean>>>(
    ["owner", "availability", branches.map((b) => b.id).join(",")],
    async () => {
      const per = await Promise.all(
        branches.map(async (b) => {
          const rows = await listAll<AvailabilityItem>(
            `/branches/${b.id}/menu/availability/products`,
          ).catch(() => []);
          return [b.id, Object.fromEntries(rows.map((r) => [r.productId, r.available]))] as const;
        }),
      );
      return Object.fromEntries(per);
    },
    { enabled: branches.length > 0 },
  );
  const cats = useMemo(() => flattenCats(catsQ.data ?? []), [catsQ.data]);
  const ordered = useMemo(
    () =>
      cats
        .filter((c) => !c.parentId)
        .flatMap((c) => [c, ...cats.filter((s) => s.parentId === c.id)]),
    [cats],
  );
  const products = productsQ.data ?? [];
  const availability = availQ.data ?? {};
  const [cat, setCat] = useState("all");
  const [q, setQ] = useState("");
  const [state, setState] = useState("all");
  const [edit, setEdit] = useState<{ id: string | null; isNew: boolean } | null>(null);
  const [catEdit, setCatEdit] = useState<{ c: Partial<CategoryRow>; isNew: boolean } | null>(null);
  const [catDel, setCatDel] = useState<CategoryRow | null>(null);

  const isActive = (p: ProductListItem) => statusKey(p.status) === "active";
  const inCat = (p: ProductListItem) =>
    cat === "all" ||
    p.categoryId === cat ||
    cats.find((c) => c.id === p.categoryId)?.parentId === cat;
  const list = products
    .filter(inCat)
    .filter(
      (p) =>
        state === "all" ||
        (state === "active"
          ? isActive(p)
          : state === "inactive"
            ? !isActive(p)
            : branches.some((b) => availability[b.id]?.[p.id] === false)),
    )
    .filter((p) => !q || p.name.toLowerCase().includes(q.toLowerCase()));
  const drafts = products.filter((p) => !isActive(p)).length;

  const toggleActive = useTMutation(
    async ({ p, v }: { p: ProductListItem; v: boolean }) => {
      const detail = await tapi<ProductDetail>(`/menu/products/${p.id}`);
      return tpost(`/menu/products/${p.id}/${v ? "reactivate" : "deactivate"}`, {
        concurrencyToken: detail.concurrencyToken,
      });
    },
    {
      invalidate: [
        ["owner", "products"],
        ["owner", "availability"],
      ],
    },
  );
  const toggleAvail = useTMutation(
    ({ branchId, productId, v }: { branchId: string; productId: string; v: boolean }) =>
      tput(`/branches/${branchId}/menu/availability/products/${productId}`, {
        available: v,
        reason: "manual",
      }),
    { invalidate: [["owner", "availability"]] },
  );
  const catLifecycle = useTMutation(
    ({ c, action }: { c: CategoryRow; action: "deactivate" | "reactivate" }) =>
      tpost(`/menu/categories/${c.id}/${action}`, { concurrencyToken: c.concurrencyToken }),
    { invalidate: [["owner", "categories"]], success: t("Category updated", "تم تحديث التصنيف") },
  );

  return (
    <>
      <PageHeader
        title={t("Menu", "القائمة")}
        description={t(
          `${num(products.length)} products in ${num(cats.length)} categories. Changes reflect immediately in the guest menu.`,
          `${num(products.length)} صنف في ${num(cats.length)} تصنيف. التعديلات تظهر فورًا في قائمة الضيف.`,
        )}
        actions={
          <>
            <Button asChild variant="cream">
              <Link to="/owner/menu/import">
                <ScanText />
                {t("Import from photo", "استيراد من صورة")}
              </Link>
            </Button>
            <Button onClick={() => setEdit({ id: null, isNew: true })} disabled={!cats.length}>
              <Plus />
              {t("New product", "صنف جديد")}
            </Button>
          </>
        }
      />
      {drafts > 0 && (
        <div className="row-in mb-4 flex flex-wrap items-center gap-3 rounded-2xl border border-warning/40 bg-warning-soft p-4 text-sm">
          <ScanText className="size-5 text-warning" />
          <p className="flex-1">
            {t(
              `${drafts} item(s) are inactive. Review and activate them to publish.`,
              `${drafts} صنف غير مفعّل. راجعها وفعّلها للنشر.`,
            )}
          </p>
          <Button size="sm" variant="outline" onClick={() => setState("inactive")}>
            {t("Show drafts", "عرض المسودات")}
          </Button>
        </div>
      )}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[240px_minmax(0,1fr)]">
        <aside className="surface-card h-fit p-3 lg:sticky lg:top-20">
          <div className="mb-2 flex items-center justify-between px-2">
            <p className="text-sm font-bold">{t("Categories", "التصنيفات")}</p>
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label={t("Add category", "إضافة تصنيف")}
              onClick={() =>
                setCatEdit({
                  c: { name: "", parentId: null, sortOrder: cats.length + 1 },
                  isNew: true,
                })
              }
            >
              <FolderPlus />
            </Button>
          </div>
          <ul className="flex gap-1 overflow-x-auto lg:flex-col">
            <li>
              <CatBtn
                active={cat === "all"}
                onClick={() => setCat("all")}
                label={t("All products", "كل الأصناف")}
                count={products.length}
              />
            </li>
            {ordered.map((c) => (
              <li key={c.id} className={cn("group flex items-center", c.parentId && "lg:ps-4")}>
                <CatBtn
                  active={cat === c.id}
                  onClick={() => setCat(c.id)}
                  label={c.name}
                  count={products.filter((p) => p.categoryId === c.id).length}
                />
                <button
                  className="hidden size-7 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-muted group-hover:grid group-focus-within:grid"
                  onClick={() => setCatEdit({ c, isNew: false })}
                  aria-label={t("Edit category", "تعديل التصنيف")}
                >
                  <Pencil className="size-3.5" />
                </button>
              </li>
            ))}
          </ul>
        </aside>
        <section>
          <div className="mb-4 flex flex-col gap-2 sm:flex-row">
            <SearchInput
              value={q}
              onChange={setQ}
              placeholder={t("Search products…", "ابحث عن صنف…")}
              className="sm:max-w-xs"
            />
            <Select value={state} onValueChange={setState}>
              <SelectTrigger className="sm:w-52">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t("All products", "كل الأصناف")}</SelectItem>
                <SelectItem value="active">{t("Active", "مفعّل")}</SelectItem>
                <SelectItem value="inactive">
                  {t("Inactive / drafts", "غير مفعّل / مسودات")}
                </SelectItem>
                <SelectItem value="unavailable">
                  {t("Unavailable in a branch", "غير متاح في فرع")}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
          <QueryState
            isLoading={productsQ.isLoading || catsQ.isLoading}
            error={productsQ.error ?? catsQ.error}
            refetch={() => {
              void productsQ.refetch();
              void catsQ.refetch();
            }}
          >
            {list.length === 0 ? (
              <EmptyState
                icon={UtensilsCrossed}
                title={
                  products.length
                    ? t("No products match", "لا توجد أصناف مطابقة")
                    : t("Your menu is empty", "قائمتك فارغة")
                }
                description={
                  products.length
                    ? t("Try another search or category.", "جرب بحثًا أو تصنيفًا آخر.")
                    : t(
                        "Add products manually or import them from a menu photo.",
                        "أضف الأصناف يدويًا أو استوردها من صورة القائمة.",
                      )
                }
                action={
                  <Button
                    onClick={() => setEdit({ id: null, isNew: true })}
                    disabled={!cats.length}
                  >
                    <Plus />
                    {t("New product", "صنف جديد")}
                  </Button>
                }
              />
            ) : (
              <ul className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">
                {list.map((p, i) => (
                  <li
                    key={p.id}
                    className={cn(
                      "row-in surface-card overflow-hidden",
                      !isActive(p) && "opacity-80",
                    )}
                    style={{ animationDelay: `${Math.min(i, 12) * 30}ms` }}
                  >
                    <div className="flex gap-3 p-4">
                      <div className="size-20 shrink-0 overflow-hidden rounded-xl bg-muted">
                        <div className="grid h-full place-items-center text-muted-foreground">
                          <ImageOff className="size-5" />
                        </div>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <p className="font-bold leading-snug">{p.name}</p>
                          <button
                            onClick={() => setEdit({ id: p.id, isNew: false })}
                            className="press grid size-8 shrink-0 place-items-center rounded-lg hover:bg-muted"
                            aria-label={t("Edit", "تعديل")}
                          >
                            <Pencil className="size-4" />
                          </button>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {cats.find((c) => c.id === p.categoryId)?.name} ·{" "}
                          {p.kind === "Food" ? t("Food", "طعام") : t("Drink", "مشروب")}
                          {p.caffeine && <> · {t("Caffeine", "كافيين")}</>}
                        </p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          <span className="num font-bold text-secondary">
                            {p.defaultSizePrice != null ? money(n(p.defaultSizePrice)) : "—"}
                          </span>
                          {!isActive(p) && (
                            <Badge variant="warning">{t("Inactive", "غير مفعّل")}</Badge>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t bg-tint/60 px-4 py-2.5">
                      <label className="flex items-center gap-2 text-xs font-semibold">
                        <Switch
                          checked={isActive(p)}
                          disabled={toggleActive.isPending}
                          onCheckedChange={(v) =>
                            toggleActive.mutate(
                              { p, v },
                              {
                                onSuccess: () =>
                                  toast.success(
                                    v
                                      ? t("Published to guest menu", "تم النشر في قائمة الضيف")
                                      : t("Hidden from guest menu", "تم الإخفاء من قائمة الضيف"),
                                  ),
                              },
                            )
                          }
                          aria-label={t("Active", "مفعّل")}
                        />
                        {t("Active", "مفعّل")}
                      </label>
                      {branches.map((b) => (
                        <label
                          key={b.id}
                          className="flex items-center gap-1.5 text-xs text-muted-foreground"
                        >
                          <Switch
                            className="scale-75"
                            checked={availability[b.id]?.[p.id] !== false}
                            disabled={toggleAvail.isPending}
                            onCheckedChange={(v) =>
                              toggleAvail.mutate(
                                { branchId: b.id, productId: p.id, v },
                                {
                                  onSuccess: () =>
                                    toast(
                                      v
                                        ? t(`Available at ${b.name}`, `متاح في ${b.name}`)
                                        : t(
                                            `Marked unavailable at ${b.name}`,
                                            `غير متاح في ${b.name}`,
                                          ),
                                    ),
                                },
                              )
                            }
                          />
                          {b.name}
                        </label>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </QueryState>
        </section>
      </div>
      <ProductEditor
        open={!!edit}
        onOpenChange={(o) => !o && setEdit(null)}
        productId={edit?.id ?? null}
        isNew={!!edit?.isNew}
        categories={ordered}
        branches={branches}
      />
      <CategoryDialog
        edit={catEdit}
        cats={cats.filter((c) => !c.parentId)}
        onClose={() => setCatEdit(null)}
        onDelete={(c) => {
          setCatEdit(null);
          setCatDel(c);
        }}
      />
      <ConfirmDialog
        open={!!catDel}
        onOpenChange={(o) => !o && setCatDel(null)}
        destructive
        title={t("Deactivate this category?", "إيقاف هذا التصنيف؟")}
        description={
          catDel && products.some((p) => p.categoryId === catDel.id)
            ? t(
                "This category still has products; they will be hidden with it.",
                "هذا التصنيف يحتوي على أصناف؛ ستختفي معه.",
              )
            : t(
                "Categories can't be hard-deleted; you can reactivate later.",
                "لا يمكن حذف التصنيفات نهائيًا؛ يمكنك إعادة التفعيل لاحقًا.",
              )
        }
        confirmLabel={t("Deactivate", "إيقاف")}
        onConfirm={() => {
          if (catDel) catLifecycle.mutate({ c: catDel, action: "deactivate" });
          if (catDel && cat === catDel.id) setCat("all");
        }}
      />
    </>
  );
}

function CatBtn({
  active,
  onClick,
  label,
  count,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  count: number;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "press flex w-full shrink-0 items-center justify-between gap-3 whitespace-nowrap rounded-xl px-3 py-2 text-sm transition-colors",
        active ? "bg-primary text-primary-foreground" : "hover:bg-muted",
      )}
    >
      <span className="truncate">{label}</span>
      <span className={cn("num text-xs", active ? "opacity-80" : "text-muted-foreground")}>
        {count}
      </span>
    </button>
  );
}

function CategoryDialog({
  edit,
  cats,
  onClose,
  onDelete,
}: {
  edit: { c: Partial<CategoryRow>; isNew: boolean } | null;
  cats: CategoryRow[];
  onClose: () => void;
  onDelete: (c: CategoryRow) => void;
}) {
  const { t } = useI18n();
  const [c, setC] = useState<Partial<CategoryRow> | null>(null);
  const [err, setErr] = useState("");
  if (edit && (c === null || (c?.id !== edit.c.id && !(edit.isNew && c && !c.id)))) {
    setC(edit.c);
    setErr("");
  }
  const save = useTMutation(
    () =>
      edit?.isNew
        ? tpost("/menu/categories", {
            name: c!.name?.trim(),
            sortOrder: n(c!.sortOrder),
            parentId: c!.parentId ?? null,
          })
        : tput(`/menu/categories/${c!.id}`, {
            name: c!.name?.trim(),
            sortOrder: n(c!.sortOrder),
            concurrencyToken: c!.concurrencyToken,
          }),
    { invalidate: [["owner", "categories"]], success: t("Category saved", "تم حفظ التصنيف") },
  );
  const reactivate = useTMutation(
    () => tpost(`/menu/categories/${c!.id}/reactivate`, { concurrencyToken: c!.concurrencyToken }),
    {
      invalidate: [["owner", "categories"]],
      success: t("Category reactivated", "تمت إعادة تفعيل التصنيف"),
    },
  );
  return (
    <Dialog
      open={!!edit}
      onOpenChange={(o) => {
        if (!o) {
          onClose();
          setC(null);
        }
      }}
    >
      <DialogContent className="rounded-2xl">
        <DialogHeader className="text-start">
          <DialogTitle>
            {edit?.isNew ? t("New category", "تصنيف جديد") : t("Edit category", "تعديل التصنيف")}
          </DialogTitle>
        </DialogHeader>
        {c && (
          <div className="space-y-4">
            <Field label={t("Name", "الاسم")} required error={err}>
              <Input
                value={c.name ?? ""}
                onChange={(e) => {
                  setC({ ...c, name: e.target.value });
                  setErr("");
                }}
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t("Parent category (optional)", "التصنيف الرئيسي (اختياري)")}>
                <Select
                  value={c.parentId ?? "none"}
                  disabled={!edit?.isNew}
                  onValueChange={(v) => setC({ ...c, parentId: v === "none" ? null : v })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">
                      {t("None — top level", "بدون — مستوى رئيسي")}
                    </SelectItem>
                    {cats
                      .filter((x) => x.id !== c.id)
                      .map((x) => (
                        <SelectItem key={x.id} value={x.id}>
                          {x.name}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label={t("Sort order", "ترتيب العرض")}>
                <Input
                  type="number"
                  value={n(c.sortOrder)}
                  onChange={(e) => setC({ ...c, sortOrder: Number(e.target.value) })}
                />
              </Field>
            </div>
            {!edit?.isNew && statusKey(c.status) !== "active" && (
              <Button
                variant="outline"
                size="sm"
                disabled={reactivate.isPending}
                onClick={() => reactivate.mutate(undefined, { onSuccess: onClose })}
              >
                {t("Reactivate category", "إعادة تفعيل التصنيف")}
              </Button>
            )}
          </div>
        )}
        <DialogFooter className="gap-2 sm:justify-between">
          {!edit?.isNew && c?.id ? (
            <Button
              variant="ghost"
              className="text-destructive"
              onClick={() => onDelete(c as CategoryRow)}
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
              onClick={() => {
                if (!c?.name?.trim()) {
                  setErr(t("Name is required.", "الاسم مطلوب."));
                  return;
                }
                save.mutate(undefined, {
                  onSuccess: () => {
                    onClose();
                    setC(null);
                  },
                });
              }}
            >
              {t("Save", "حفظ")}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
