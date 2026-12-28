import { useState } from "react";
import { Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/** Menu product as served by the backend (guest menu / product detail).
 *  Backend names are single-language strings; sizes carry absolute prices. */
export interface MenuProduct {
  id: string;
  name: string;
  description?: string | null;
  categoryId: string;
  categoryName?: string;
  parentCategoryId?: string | null;
  parentCategoryName?: string | null;
  prepMinutes?: number | null;
  tags: string[];
  sizes: { id: string; name: string; price: number; isDefault: boolean }[];
  addons: { id: string; name: string; price: number }[];
  imageUrl?: string | null;
}
/** Client-side basket line (basket stays on the device until submit). */
export interface BasketLine {
  key: string;
  productId: string;
  sizeId: string;
  addOnIds: string[];
  qty: number;
  note?: string;
}
export const defaultSize = (p: MenuProduct) => p.sizes.find((s) => s.isDefault) ?? p.sizes[0];
export const productPrice = (p: MenuProduct) => defaultSize(p)?.price ?? 0;
export function lineUnitPrice(p: MenuProduct, sizeId: string | null, addOnIds: string[]) {
  const size = p.sizes.find((x) => x.id === sizeId) ?? defaultSize(p);
  return (size?.price ?? 0) + p.addons.filter((a) => addOnIds.includes(a.id)).reduce((s, a) => s + a.price, 0);
}

/** Shared product customization (sizes, add-ons, qty, note) for guests and captains.
 *  NOTE: the backend order-line schema has no note field yet — the note is kept
 *  in the basket UI only and is not sent (see report-staff-guest.md). */
export function CustomizerBody({ product, onAdd, showImage = true }: { product: MenuProduct; onAdd: (l: Omit<BasketLine, "key">) => void; showImage?: boolean }) {
  const { t, money } = useI18n();
  const [sizeId, setSize] = useState<string | null>(defaultSize(product)?.id ?? null);
  const [addOnIds, setAddOns] = useState<string[]>([]);
  const [qty, setQty] = useState(1);
  const [note, setNote] = useState("");
  const unit = lineUnitPrice(product, sizeId, addOnIds);
  return (
    <div className="flex flex-col">
      {showImage && product.imageUrl && <div className="relative -mx-4 -mt-2 mb-4 aspect-[16/10] overflow-hidden sm:mx-0 sm:rounded-2xl"><img src={product.imageUrl} alt="" className="h-full w-full object-cover" /></div>}
      <h2 className="text-xl font-bold">{product.name}</h2>
      {product.description && <p className="mt-1 text-sm text-muted-foreground">{product.description}</p>}
      {product.prepMinutes != null && <p className="mt-1 text-xs text-muted-foreground">~{product.prepMinutes} {t("min", "د")}</p>}
      {product.sizes.length > 0 && (
        <fieldset className="mt-5">
          <legend className="mb-2 text-sm font-bold">{t("Size", "الحجم")}</legend>
          <div className="grid grid-cols-3 gap-2">
            {product.sizes.map((s) => (
              <button key={s.id} type="button" onClick={() => setSize(s.id)} aria-pressed={sizeId === s.id} className={cn("press rounded-xl border p-2.5 text-center text-sm transition-colors", sizeId === s.id ? "border-secondary bg-chip font-semibold" : "hover:bg-muted")}>
                {s.name}<span className="num block text-[11px] text-muted-foreground">{money(s.price)}</span>
              </button>
            ))}
          </div>
        </fieldset>
      )}
      {product.addons.length > 0 && (
        <fieldset className="mt-5">
          <legend className="mb-2 text-sm font-bold">{t("Add-ons", "الإضافات")}</legend>
          <div className="flex flex-wrap gap-2">
            {product.addons.map((a) => {
              const on = addOnIds.includes(a.id);
              return <button key={a.id} type="button" onClick={() => setAddOns(on ? addOnIds.filter((x) => x !== a.id) : [...addOnIds, a.id])} aria-pressed={on} className={cn("press rounded-full border px-3 py-1.5 text-sm transition-colors", on ? "border-secondary bg-chip font-semibold" : "hover:bg-muted")}>{a.name} <span className="num text-xs text-muted-foreground">+{money(a.price)}</span></button>;
            })}
          </div>
        </fieldset>
      )}
      <label className="mt-5 block text-sm font-bold">{t("Note for the barista (optional)", "ملاحظة للباريستا (اختياري)")}
        <Textarea rows={2} maxLength={120} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("e.g. less sugar", "مثال: سكر خفيف")} className="mt-2 font-normal" />
      </label>
      <div className="mt-5 flex items-center gap-3">
        <div className="inline-flex items-center rounded-full border bg-card">
          <button type="button" className="press grid size-11 place-items-center" onClick={() => setQty(Math.max(1, qty - 1))} aria-label={t("Decrease", "تقليل")}><Minus className="size-4" /></button>
          <span className="num w-8 text-center font-bold" aria-live="polite">{qty}</span>
          <button type="button" className="press grid size-11 place-items-center" onClick={() => setQty(Math.min(20, qty + 1))} aria-label={t("Increase", "زيادة")}><Plus className="size-4" /></button>
        </div>
        <Button size="lg" className="flex-1" disabled={!sizeId} onClick={() => sizeId && onAdd({ productId: product.id, sizeId, addOnIds, qty, note: note.trim() || undefined })}>
          {t("Add", "إضافة")} · <span className="num">{money(unit * qty)}</span>
        </Button>
      </div>
    </div>
  );
}
