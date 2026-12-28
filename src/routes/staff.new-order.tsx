import { useMemo, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Minus, Plus, ShoppingBasket, Trash2, Wifi } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/app/PageHeader";
import { Field } from "@/components/app/Field";
import { SearchInput } from "@/components/app/SearchInput";
import { RoleGate } from "@/components/app/RoleGate";
import { CustomizerBody, lineUnitPrice, productPrice, type BasketLine, type MenuProduct } from "@/components/menu/Customizer";
import { useStaffScope } from "@/components/staff/scope";
import { staffApi, num, idem, useInvalidateStaff } from "@/components/staff/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/staff/new-order")({ component: () => <RoleGate allow={["captain"]}><AssistedOrder /></RoleGate> });

function AssistedOrder() {
  const { t, money } = useI18n();
  const { branch } = useStaffScope();
  const nav = useNavigate();
  const invalidate = useInvalidateStaff();
  const [tableId, setTableId] = useState("");
  const [name, setName] = useState("");
  const [cat, setCat] = useState("all");
  const [q, setQ] = useState("");
  const [lines, setLines] = useState<BasketLine[]>([]);
  const [wifi, setWifi] = useState<string | null>(null);
  const [pick, setPick] = useState<MenuProduct | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [idemKey, setIdemKey] = useState(() => idem());

  const tablesQ = useQuery({ queryKey: ["staff", "tables", branch?.id], enabled: !!branch, queryFn: () => staffApi.tables(branch!.id) });
  const catsQ = useQuery({ queryKey: ["staff", "categories"], queryFn: staffApi.categories, staleTime: 60_000 });
  // Product list has no sizes/addons, so details are fetched per product.
  const menuQ = useQuery({
    queryKey: ["staff", "menu-details"], staleTime: 60_000,
    queryFn: async (): Promise<MenuProduct[]> => {
      const list = await staffApi.products();
      const details = await Promise.all(list.items.map((p) => staffApi.product(p.id).catch(() => null)));
      return details.filter(Boolean).map((d) => ({
        id: d!.id, name: d!.name, description: d!.description, categoryId: d!.categoryId,
        prepMinutes: d!.preparationMinutes, tags: (d!.tags ?? []).map((x) => x.tag),
        sizes: (d!.sizes ?? []).filter((s) => s.status.toLowerCase() === "active").map((s) => ({ ...s, price: num(s.price) })),
        addons: (d!.addons ?? []).filter((a) => a.status.toLowerCase() === "active").map((a) => ({ id: a.id, name: a.name, price: num(a.price) })),
      }));
    },
  });
  const availQ = useQuery({
    queryKey: ["staff", "availability", branch?.id], enabled: !!branch,
    queryFn: () => staffApi.availability(branch!.id),
  });
  const wifiQ = useQuery({
    queryKey: ["staff", "wifi-packages"], staleTime: 60_000,
    queryFn: async () => {
      const settings = await staffApi.wifiSettings().catch(() => ({ policy: "" }));
      if (settings.policy.toLowerCase() !== "paid") return [];
      return (await staffApi.wifiPackages()).items;
    },
  });

  const tables = [...(tablesQ.data?.items ?? [])].sort((a, b) => num(a.number) - num(b.number));
  const catTree = catsQ.data?.items ?? [];
  const cats = catTree.flatMap((c) => [c, ...(c.children ?? [])]);
  const parentOf = (categoryId: string) => cats.find((c) => c.id === categoryId)?.parentId ?? categoryId;
  const allProducts = menuQ.data ?? [];
  const products = useMemo(() => allProducts.filter((p) =>
    (cat === "all" || p.categoryId === cat || parentOf(p.categoryId) === cat) &&
    (!q || p.name.toLowerCase().includes(q.toLowerCase()))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [allProducts, cat, q, catsQ.data]);
  const pkgs = wifiQ.data ?? [];
  const unavailable = new Set((availQ.data?.items ?? []).filter((a) => !a.available).map((a) => a.productId));
  const total = lines.reduce((s, l) => { const p = allProducts.find((x) => x.id === l.productId); return s + (p ? lineUnitPrice(p, l.sizeId, l.addOnIds) * l.qty : 0); }, 0)
    + num(pkgs.find((w) => w.id === wifi)?.price);

  const submit = async () => {
    const e: Record<string, string> = {};
    if (!tableId) e.table = t("Choose the table.", "اختر الطاولة.");
    if (!name.trim()) e.name = t("Enter the customer's display name.", "أدخل اسم العميل.");
    else if (/\d/.test(name)) e.name = t("The display name can't contain digits.", "الاسم لا يمكن أن يحتوي على أرقام.");
    if (!lines.length && !wifi) e.basket = t("Add at least one item.", "أضف صنفًا واحدًا على الأقل.");
    if (!lines.length && wifi) e.basket = t("WiFi-only assisted orders aren't supported yet — add an item.", "طلب واي فاي فقط غير مدعوم بعد — أضف صنفًا.");
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      const r = await staffApi.assistedOrder({
        tableId,
        serviceType: "DineIn",
        guestDisplayName: name.trim(),
        expectedTotal: total,
        lines: lines.map((l, ix) => {
          const p = allProducts.find((x) => x.id === l.productId)!;
          return {
            productId: l.productId,
            sizeId: l.sizeId,
            addonIds: l.addOnIds,
            quantity: l.qty,
            expectedUnitPrice: num(p.sizes.find((s) => s.id === l.sizeId)?.price),
            expectedAddonPrices: l.addOnIds.map((id) => num(p.addons.find((a) => a.id === id)?.price)),
            // WiFi package rides on the first line (schema: wifiPackageId per line).
            wifiPackageId: ix === 0 ? wifi : null,
          };
        }),
      }, idemKey);
      invalidate();
      toast.success(t(`Order #${num(r.orderNumber)} sent — waiting acceptance in the feed`, `تم إرسال الطلب #${num(r.orderNumber)} — بانتظار القبول`));
      setLines([]); setWifi(null); setName(""); setIdemKey(idem());
      nav({ to: "/staff" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("Something went wrong", "حدث خطأ"));
    } finally { setBusy(false); }
  };

  return (
    <>
      <PageHeader title={t("Captain-assisted order", "طلب بمساعدة الكابتن")} description={t("For guests who prefer not to scan. Goes through the same order and bill flow as QR orders.", "للضيوف الذين لا يفضلون المسح. يمر بنفس مسار الطلب والفاتورة.")} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <section>
          <div className="mb-4 flex flex-col gap-2 sm:flex-row"><SearchInput value={q} onChange={setQ} placeholder={t("Search menu…", "ابحث في القائمة…")} className="sm:max-w-xs" /></div>
          <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
            {[{ id: "all", name: t("All", "الكل") }, ...catTree].map((c) => <button key={c.id} onClick={() => setCat(c.id)} className={cn("press shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition-colors", cat === c.id ? "bg-primary text-primary-foreground" : "bg-muted hover:bg-chip")}>{c.name}</button>)}
          </div>
          {menuQ.isLoading ? <p className="p-6 text-sm text-muted-foreground">{t("Loading menu…", "جارٍ تحميل القائمة…")}</p>
          : menuQ.isError ? <p role="alert" className="rounded-2xl bg-danger-soft p-4 text-sm text-destructive">{(menuQ.error as Error).message}</p>
          : (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
              {products.map((p) => {
                const off = unavailable.has(p.id);
                return (
                  <li key={p.id}>
                    <button disabled={off} onClick={() => setPick(p)} className={cn("hover-lift surface-card w-full overflow-hidden text-start", off && "cursor-not-allowed opacity-50")}>
                      <div className="aspect-[4/3] bg-muted">{p.imageUrl && <img src={p.imageUrl} alt="" loading="lazy" className="h-full w-full object-cover" />}</div>
                      <div className="p-3"><p className="line-clamp-1 text-sm font-semibold">{p.name}</p><p className="num text-sm font-bold text-secondary">{off ? t("Unavailable", "غير متاح") : money(productPrice(p))}</p></div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
        <aside className="surface-card h-fit space-y-4 p-5 lg:sticky lg:top-20">
          <div className="flex items-center gap-2"><ShoppingBasket className="size-5 text-secondary" /><p className="font-bold">{t("Order", "الطلب")}</p></div>
          <Field label={t("Table", "الطاولة")} required error={errors.table}><Select value={tableId} onValueChange={(v) => { setTableId(v); setErrors((x) => ({ ...x, table: "" })); }}><SelectTrigger><SelectValue placeholder={t("Choose table…", "اختر الطاولة…")} /></SelectTrigger><SelectContent>{tables.map((x) => <SelectItem key={x.id} value={x.id}>{t("Table", "طاولة")} {num(x.number)}{x.label ? ` · ${x.label}` : ""}</SelectItem>)}</SelectContent></Select></Field>
          <Field label={t("Customer display name", "اسم العميل")} required error={errors.name} hint={t("Shown on the ticket and bill. No customer account is created.", "يظهر على التذكرة والفاتورة. لا يتم إنشاء حساب.")}><Input value={name} maxLength={64} onChange={(e) => { setName(e.target.value); setErrors((x) => ({ ...x, name: "" })); }} placeholder={t("e.g. Ahmed", "مثال: أحمد")} /></Field>
          {lines.length === 0 ? <p className={cn("rounded-xl border border-dashed p-4 text-center text-sm", errors.basket ? "border-destructive text-destructive" : "text-muted-foreground")}>{errors.basket || t("Tap products to add them.", "اضغط على الأصناف لإضافتها.")}</p> : (
            <ul className="divide-y rounded-xl border">
              {lines.map((l) => {
                const p = allProducts.find((x) => x.id === l.productId)!;
                const v = p.sizes.find((x) => x.id === l.sizeId);
                return (
                  <li key={l.key} className="row-in flex items-center gap-2 p-2.5 text-sm">
                    <div className="min-w-0 flex-1"><p className="truncate font-semibold">{p.name}</p><p className="truncate text-[11px] text-muted-foreground">{[v?.name, ...p.addons.filter((a) => l.addOnIds.includes(a.id)).map((a) => a.name), l.note].filter(Boolean).join(" · ")}</p></div>
                    <div className="flex items-center rounded-full border"><button className="press grid size-8 place-items-center" onClick={() => setLines(lines.map((x) => (x.key === l.key ? { ...x, qty: x.qty - 1 } : x)).filter((x) => x.qty > 0))} aria-label={t("Decrease", "تقليل")}>{l.qty === 1 ? <Trash2 className="size-3.5" /> : <Minus className="size-3.5" />}</button><span className="num w-5 text-center text-xs font-bold">{l.qty}</span><button className="press grid size-8 place-items-center" onClick={() => setLines(lines.map((x) => (x.key === l.key ? { ...x, qty: Math.min(20, x.qty + 1) } : x)))} aria-label={t("Increase", "زيادة")}><Plus className="size-3.5" /></button></div>
                    <span className="num w-16 text-end font-semibold">{money(lineUnitPrice(p, l.sizeId, l.addOnIds) * l.qty)}</span>
                  </li>
                );
              })}
            </ul>
          )}
          {pkgs.length > 0 && (
            <div><p className="mb-2 flex items-center gap-1.5 text-sm font-semibold"><Wifi className="size-4" />{t("WiFi package", "باقة واي فاي")}</p>
              <div className="flex flex-wrap gap-2">{pkgs.map((w) => <button key={w.id} onClick={() => setWifi(wifi === w.id ? null : w.id)} aria-pressed={wifi === w.id} className={cn("press rounded-full border px-3 py-1.5 text-xs", wifi === w.id ? "border-secondary bg-chip font-semibold" : "")}>{w.name} · <span className="num">{money(num(w.price))}</span></button>)}</div>
            </div>
          )}
          <div className="flex items-center justify-between border-t pt-4"><span className="text-muted-foreground">{t("Total", "الإجمالي")}</span><span className="num text-xl font-bold">{money(total)}</span></div>
          <Button size="lg" className="w-full" disabled={busy} onClick={() => void submit()}><CheckCircle2 />{t("Submit order", "إرسال الطلب")}</Button>
        </aside>
      </div>
      <Dialog open={!!pick} onOpenChange={(o) => !o && setPick(null)}>
        <DialogContent className="max-h-[92vh] overflow-y-auto rounded-2xl sm:max-w-md">
          <DialogTitle className="sr-only">{pick?.name ?? ""}</DialogTitle>
          {pick && <CustomizerBody key={pick.id} product={pick} showImage={false} onAdd={(l) => { setLines((ls) => [...ls, { ...l, key: idem() }]); setErrors((x) => ({ ...x, basket: "" })); setPick(null); toast.success(t("Added", "تمت الإضافة")); }} />}
        </DialogContent>
      </Dialog>
    </>
  );
}
