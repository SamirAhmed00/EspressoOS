import { useEffect, useState } from "react";
import { ImagePlus, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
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
import { Field } from "@/components/app/Field";
import { ConfirmDialog } from "@/components/app/ConfirmDialog";
import { useI18n } from "@/lib/i18n";
import { tapi } from "@/lib/api/client";
import {
  listAll,
  n,
  tget,
  tpost,
  tput,
  useTMutation,
  useTQuery,
  type Branch,
  type Num,
} from "./api";
import { cn } from "@/lib/utils";

export interface CategoryRow {
  id: string;
  parentId?: string | null;
  name: string;
  sortOrder: Num;
  status: string;
  concurrencyToken: string;
  children?: CategoryRow[];
}
export interface ProductDetail {
  id: string;
  categoryId: string;
  name: string;
  description?: string | null;
  ingredients?: string | null;
  kind: string;
  caffeine: boolean;
  preparationMinutes?: Num | null;
  sortOrder: Num;
  status: string;
  sizes: { id: string; name: string; price: Num; isDefault: boolean; status: string }[];
  addons: { id: string; name: string; price: Num; status: string }[];
  tags: { id: string; tag: string; status: string }[];
  concurrencyToken: string;
}
interface SizeRow {
  id?: string;
  name: string;
  price: number;
  isDefault: boolean;
}
interface AddonRow {
  id?: string;
  name: string;
  price: number;
}
interface Draft {
  name: string;
  description: string;
  ingredients: string;
  categoryId: string;
  kind: string;
  caffeine: boolean;
  preparationMinutes: number;
  sortOrder: number;
  sizes: SizeRow[];
  addons: AddonRow[];
  tags: string;
}
const emptyDraft = (categoryId: string): Draft => ({
  name: "",
  description: "",
  ingredients: "",
  categoryId,
  kind: "Drink",
  caffeine: false,
  preparationMinutes: 5,
  sortOrder: 0,
  sizes: [{ name: "Regular", price: 0, isDefault: true }],
  addons: [],
  tags: "",
});

/**
 * Product editor wired to /menu/products. Backend has single-language names,
 * absolute size prices (no base+delta), and no product-image endpoint yet.
 */
export function ProductEditor({
  productId,
  isNew,
  categories,
  branches,
  open,
  onOpenChange,
}: {
  productId: string | null;
  isNew: boolean;
  categories: CategoryRow[];
  branches: Branch[];
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const { t, money, dir } = useI18n();
  const detailQ = useTQuery<ProductDetail>(
    ["owner", "product", productId],
    tget(`/menu/products/${productId}`),
    {
      enabled: open && !!productId && !isNew,
    },
  );
  const [p, setP] = useState<Draft>(() => emptyDraft(categories[0]?.id ?? ""));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [del, setDel] = useState(false);
  useEffect(() => {
    if (!open) return;
    setErrors({});
    if (isNew || !productId) setP(emptyDraft(categories[0]?.id ?? ""));
  }, [open, isNew, productId, categories]);
  useEffect(() => {
    const d = detailQ.data;
    if (open && d && !isNew) {
      setP({
        name: d.name,
        description: d.description ?? "",
        ingredients: d.ingredients ?? "",
        categoryId: d.categoryId,
        kind: d.kind,
        caffeine: d.caffeine,
        preparationMinutes: n(d.preparationMinutes) || 5,
        sortOrder: n(d.sortOrder),
        sizes: d.sizes.length
          ? d.sizes.map((s) => ({
              id: s.id,
              name: s.name,
              price: n(s.price),
              isDefault: s.isDefault,
            }))
          : [{ name: "Regular", price: 0, isDefault: true }],
        addons: d.addons.map((a) => ({ id: a.id, name: a.name, price: n(a.price) })),
        tags: d.tags.map((x) => x.tag).join(", "),
      });
    }
  }, [open, detailQ.data, isNew]);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => {
    setP((x) => ({ ...x, [k]: v }));
    setErrors((e) => ({ ...e, [k]: "" }));
  };
  const invalidate = [
    ["owner", "products"],
    ["owner", "product", productId],
    ["owner", "availability"],
  ];
  const save = useTMutation(
    () => {
      const body = {
        categoryId: p.categoryId,
        name: p.name.trim(),
        description: p.description || null,
        ingredients: p.ingredients || null,
        kind: p.kind,
        caffeine: p.caffeine,
        preparationMinutes: p.preparationMinutes || null,
        sortOrder: p.sortOrder,
        sizes: p.sizes.map((s) => ({
          ...(s.id ? { id: s.id } : {}),
          name: s.name.trim(),
          price: s.price,
          isDefault: s.isDefault,
        })),
        addons: p.addons.map((a) => ({
          ...(a.id ? { id: a.id } : {}),
          name: a.name.trim(),
          price: a.price,
        })),
        tags: p.tags
          .split(",")
          .map((x) => x.trim())
          .filter(Boolean)
          .map((tag) => ({ tag })),
      };
      return isNew
        ? tpost("/menu/products", body)
        : tput(`/menu/products/${productId}`, {
            ...body,
            concurrencyToken: detailQ.data!.concurrencyToken,
          });
    },
    {
      invalidate,
      success: isNew
        ? t("Product created", "تمت إضافة الصنف")
        : t(
            "Product saved — new orders use the updated details",
            "تم الحفظ — الطلبات الجديدة تستخدم البيانات المحدثة",
          ),
    },
  );
  const deactivate = useTMutation(
    () =>
      tpost(`/menu/products/${productId}/deactivate`, {
        concurrencyToken: detailQ.data!.concurrencyToken,
      }),
    { invalidate, success: t("Product deactivated", "تم إيقاف الصنف") },
  );
  const onSave = () => {
    const e: Record<string, string> = {};
    if (!p.name.trim()) e.name = t("Name is required.", "الاسم مطلوب.");
    if (!p.categoryId) e.categoryId = t("Choose a category.", "اختر التصنيف.");
    if (!p.sizes.length || p.sizes.some((s) => !s.name.trim() || !(s.price > 0)))
      e.sizes = t(
        "Every size needs a name and a price greater than zero.",
        "كل حجم يحتاج اسمًا وسعرًا أكبر من صفر.",
      );
    if (p.addons.some((a) => !a.name.trim() || a.price < 0))
      e.addons = t(
        "Every add-on needs a name and a price ≥ 0.",
        "كل إضافة تحتاج اسمًا وسعرًا ≥ 0.",
      );
    setErrors(e);
    if (Object.keys(e).length) {
      toast.error(t("Please fix the highlighted fields.", "من فضلك صحح الحقول المحددة."));
      return;
    }
    save.mutate(undefined, { onSuccess: () => onOpenChange(false) });
  };
  const defaultPrice = p.sizes.find((s) => s.isDefault)?.price ?? p.sizes[0]?.price ?? 0;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side={dir === "rtl" ? "left" : "right"}
        className="flex w-full flex-col gap-0 p-0 sm:max-w-2xl"
      >
        <SheetHeader className="border-b px-6 py-4 text-start">
          <SheetTitle>
            {isNew ? t("New product", "صنف جديد") : t("Edit product", "تعديل الصنف")}
          </SheetTitle>
        </SheetHeader>
        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
          {detailQ.isLoading && !isNew ? (
            <div className="skeleton-shimmer h-64 rounded-2xl" aria-busy="true" />
          ) : (
            <>
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-[160px_minmax(0,1fr)]">
                <div>
                  <div className="relative aspect-square overflow-hidden rounded-2xl border bg-muted">
                    <div className="grid h-full place-items-center text-muted-foreground">
                      <ImagePlus className="size-8" />
                    </div>
                  </div>
                  <p className="mt-2 text-center text-[11px] text-muted-foreground">
                    {t(
                      "Product images aren't supported by the backend yet.",
                      "صور الأصناف غير مدعومة في الباك إند بعد.",
                    )}
                  </p>
                </div>
                <div className="space-y-4">
                  <Field label={t("Name", "الاسم")} error={errors.name} required>
                    <Input
                      value={p.name}
                      onChange={(e) => set("name", e.target.value)}
                      aria-invalid={!!errors.name}
                    />
                  </Field>
                  <Field label={t("Description", "الوصف")}>
                    <Textarea
                      rows={2}
                      value={p.description}
                      onChange={(e) => set("description", e.target.value)}
                    />
                  </Field>
                  <Field label={t("Ingredients", "المكونات")}>
                    <Textarea
                      rows={2}
                      value={p.ingredients}
                      onChange={(e) => set("ingredients", e.target.value)}
                    />
                  </Field>
                  <div className="grid gap-4 sm:grid-cols-3">
                    <Field label={t("Kind", "النوع")}>
                      <Select value={p.kind} onValueChange={(v) => set("kind", v)}>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Drink">{t("Drink", "مشروب")}</SelectItem>
                          <SelectItem value="Food">{t("Food", "طعام")}</SelectItem>
                        </SelectContent>
                      </Select>
                    </Field>
                    <Field label={t("Prep time (min)", "وقت التحضير (د)")}>
                      <Input
                        type="number"
                        min={1}
                        value={p.preparationMinutes}
                        onChange={(e) => set("preparationMinutes", Number(e.target.value))}
                      />
                    </Field>
                    <Field label={t("Sort order", "ترتيب العرض")}>
                      <Input
                        type="number"
                        value={p.sortOrder}
                        onChange={(e) => set("sortOrder", Number(e.target.value))}
                      />
                    </Field>
                  </div>
                  <label className="flex items-center justify-between rounded-xl border p-3">
                    <span className="text-sm">{t("Contains caffeine", "يحتوي على كافيين")}</span>
                    <Switch checked={p.caffeine} onCheckedChange={(v) => set("caffeine", v)} />
                  </label>
                  <Field label={t("Category", "التصنيف")} error={errors.categoryId} required>
                    <Select value={p.categoryId} onValueChange={(v) => set("categoryId", v)}>
                      <SelectTrigger>
                        <SelectValue placeholder={t("Choose…", "اختر…")} />
                      </SelectTrigger>
                      <SelectContent>
                        {categories.map((c) => (
                          <SelectItem key={c.id} value={c.id}>
                            {c.parentId ? "— " : ""}
                            {c.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                  <Field label={t("Tags (comma separated)", "وسوم (مفصولة بفواصل)")}>
                    <Input
                      value={p.tags}
                      onChange={(e) => set("tags", e.target.value)}
                      placeholder="new, spicy"
                    />
                  </Field>
                </div>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-sm font-semibold">{t("Sizes & prices", "الأحجام والأسعار")}</p>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      set("sizes", [...p.sizes, { name: "", price: 0, isDefault: false }])
                    }
                  >
                    <Plus />
                    {t("Add", "إضافة")}
                  </Button>
                </div>
                {errors.sizes && <p className="mb-1.5 text-xs text-destructive">{errors.sizes}</p>}
                <ul className="space-y-2">
                  {p.sizes.map((s, i) => (
                    <li
                      key={s.id ?? i}
                      className="row-in grid grid-cols-[1fr_110px_auto_36px] items-center gap-2"
                    >
                      <Input
                        placeholder={t("Size name", "اسم الحجم")}
                        value={s.name}
                        onChange={(e) =>
                          set(
                            "sizes",
                            p.sizes.map((x, k) => (k === i ? { ...x, name: e.target.value } : x)),
                          )
                        }
                        className="h-9"
                      />
                      <Input
                        type="number"
                        min={0}
                        aria-label={t("Price (EGP)", "السعر (ج.م)")}
                        value={s.price || ""}
                        onChange={(e) =>
                          set(
                            "sizes",
                            p.sizes.map((x, k) =>
                              k === i ? { ...x, price: Number(e.target.value) } : x,
                            ),
                          )
                        }
                        className="h-9"
                      />
                      <label className="flex items-center gap-1.5 text-xs">
                        <Switch
                          className="scale-75"
                          checked={s.isDefault}
                          onCheckedChange={(v) =>
                            set(
                              "sizes",
                              p.sizes.map((x, k) => ({ ...x, isDefault: v && k === i })),
                            )
                          }
                        />
                        {t("Default", "الافتراضي")}
                      </label>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        className="h-9 w-9"
                        onClick={() =>
                          set(
                            "sizes",
                            p.sizes.filter((_, k) => k !== i),
                          )
                        }
                        aria-label={t("Remove", "حذف")}
                      >
                        <Trash2 />
                      </Button>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-sm font-semibold">{t("Add-ons", "الإضافات")}</p>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => set("addons", [...p.addons, { name: "", price: 0 }])}
                  >
                    <Plus />
                    {t("Add", "إضافة")}
                  </Button>
                </div>
                {errors.addons && (
                  <p className="mb-1.5 text-xs text-destructive">{errors.addons}</p>
                )}
                {p.addons.length === 0 && (
                  <p className="rounded-xl border border-dashed p-3 text-xs text-muted-foreground">
                    {t("None yet.", "لا يوجد.")}
                  </p>
                )}
                <ul className="space-y-2">
                  {p.addons.map((a, i) => (
                    <li key={a.id ?? i} className="row-in grid grid-cols-[1fr_110px_36px] gap-2">
                      <Input
                        placeholder={t("Add-on name", "اسم الإضافة")}
                        value={a.name}
                        onChange={(e) =>
                          set(
                            "addons",
                            p.addons.map((x, k) => (k === i ? { ...x, name: e.target.value } : x)),
                          )
                        }
                        className="h-9"
                      />
                      <Input
                        type="number"
                        min={0}
                        aria-label={t("Add-on price", "سعر الإضافة")}
                        value={a.price}
                        onChange={(e) =>
                          set(
                            "addons",
                            p.addons.map((x, k) =>
                              k === i ? { ...x, price: Number(e.target.value) } : x,
                            ),
                          )
                        }
                        className="h-9"
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        className="h-9 w-9"
                        onClick={() =>
                          set(
                            "addons",
                            p.addons.filter((_, k) => k !== i),
                          )
                        }
                        aria-label={t("Remove", "حذف")}
                      >
                        <Trash2 />
                      </Button>
                    </li>
                  ))}
                </ul>
              </div>

              {!isNew && productId && (
                <StationAssignment productId={productId} branches={branches} />
              )}

              <div>
                <p className="mb-2 text-sm font-semibold">{t("Guest preview", "معاينة الضيف")}</p>
                <div className="flex max-w-sm items-center gap-3 rounded-2xl border bg-card p-3 shadow-card">
                  <div className="grid size-16 shrink-0 place-items-center rounded-xl bg-muted text-muted-foreground">
                    <ImagePlus className="size-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-bold">{p.name || "—"}</p>
                    <p className="line-clamp-1 text-xs text-muted-foreground">{p.description}</p>
                    <p className="num mt-1 font-bold text-secondary">{money(defaultPrice)}</p>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
        <div className="flex items-center gap-2 border-t px-6 py-4">
          {!isNew && (
            <Button
              variant="ghost"
              className="text-destructive hover:bg-danger-soft hover:text-destructive"
              onClick={() => setDel(true)}
            >
              <Trash2 />
              {t("Deactivate", "إيقاف")}
            </Button>
          )}
          <div className="ms-auto flex gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              {t("Cancel", "إلغاء")}
            </Button>
            <Button disabled={save.isPending} onClick={onSave}>
              {t("Save product", "حفظ الصنف")}
            </Button>
          </div>
        </div>
        <ConfirmDialog
          open={del}
          onOpenChange={setDel}
          destructive
          title={t("Deactivate this product?", "إيقاف هذا الصنف؟")}
          description={t(
            "It disappears from the guest menu. Past orders keep their snapshot. You can reactivate it from the menu list.",
            "سيختفي من قائمة الضيف، وتحتفظ الطلبات السابقة ببياناتها. يمكنك إعادة تفعيله من قائمة الأصناف.",
          )}
          confirmLabel={t("Deactivate", "إيقاف")}
          onConfirm={() => deactivate.mutate(undefined, { onSuccess: () => onOpenChange(false) })}
        />
      </SheetContent>
    </Sheet>
  );
}

/** Per-branch preparation-station assignment: GET/PUT /branches/{id}/menu/products/{id}/station-assignment */
function StationAssignment({ productId, branches }: { productId: string; branches: Branch[] }) {
  const { t } = useI18n();
  const [branchId, setBranchId] = useState(branches[0]?.id ?? "");
  const activeBranch = branches.some((b) => b.id === branchId) ? branchId : (branches[0]?.id ?? "");
  const stationsQ = useTQuery<{ id: string; name: string; status: string }[]>(
    ["owner", "stations", activeBranch],
    () => listAll(`/branches/${activeBranch}/stations`),
    { enabled: !!activeBranch },
  );
  const assignmentQ = useTQuery<{
    assignment: { stationId: string } | null;
    routingState: string;
    concurrencyToken: string;
  }>(
    ["owner", "station-assignment", activeBranch, productId],
    tget(`/branches/${activeBranch}/menu/products/${productId}/station-assignment`),
    { enabled: !!activeBranch },
  );
  const assign = useTMutation(
    (stationId: string | null) =>
      tapi(`/branches/${activeBranch}/menu/products/${productId}/station-assignment`, {
        method: "PUT",
        body: { stationId, concurrencyToken: assignmentQ.data!.concurrencyToken },
      }),
    {
      invalidate: [["owner", "station-assignment", activeBranch, productId]],
      success: t("Station assignment saved", "تم حفظ محطة التحضير"),
    },
  );
  if (!branches.length) return null;
  return (
    <div className="space-y-3">
      <p className="text-sm font-semibold">{t("Preparation station", "محطة التحضير")}</p>
      <div className="grid gap-2 sm:grid-cols-2">
        <Select value={activeBranch} onValueChange={setBranchId}>
          <SelectTrigger>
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
        <Select
          value={assignmentQ.data?.assignment?.stationId ?? "none"}
          disabled={!assignmentQ.data}
          onValueChange={(v) => assign.mutate(v === "none" ? null : v)}
        >
          <SelectTrigger>
            <SelectValue placeholder={t("Choose…", "اختر…")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">{t("Unassigned", "غير مُسند")}</SelectItem>
            {(stationsQ.data ?? []).map((s) => (
              <SelectItem key={s.id} value={s.id}>
                {s.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {assignmentQ.error && (
        <p className="text-xs text-warning">
          {t(
            "Station routing isn't available for this café yet — assignment will open once the backend migration is verified.",
            "توجيه المحطات غير متاح لهذا المقهى بعد — سيُفتح الإسناد بعد التحقق من ترحيل الباك إند.",
          )}
        </p>
      )}
      {assignmentQ.data && (
        <p
          className={cn(
            "text-xs",
            assignmentQ.data.routingState === "Assigned" ? "text-success" : "text-warning",
          )}
        >
          {assignmentQ.data.routingState}
        </p>
      )}
    </div>
  );
}
