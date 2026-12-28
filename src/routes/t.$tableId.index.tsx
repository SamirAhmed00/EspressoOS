import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useQuery, useQueries } from "@tanstack/react-query";
import { BellRing, ChevronLeft, ChevronRight, ClipboardList, Copy, Minus, Plus, Receipt, Search, ShoppingBag, Sparkles, Trash2, Wifi, X } from "lucide-react";
import { toast } from "sonner";
import { GuestFrame } from "@/components/guest/GuestFrame";
import { CustomizerBody, lineUnitPrice, productPrice, type BasketLine, type MenuProduct } from "@/components/menu/Customizer";
import { QrCode } from "@/components/app/QrCard";
import { StatusBadge } from "@/components/app/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useI18n } from "@/lib/i18n";
import { normalizeStatus } from "@/components/staff/api";
import {
  guestApi, parseGuestLink, useGuestContext, toMenuProduct, num, idem, deviceId,
  loadBasket, saveBasket, loadMyOrders, rememberOrder, type GuestBasket,
} from "@/components/guest/api";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/t/$tableId/")({ component: GuestMenu });

// Discovery prompt chips (UI copy); results come from POST guest/qr/{code}/discovery.
const PROMPTS = [
  { id: "cold", en: "Something cold", ar: "حاجة ساقعة" },
  { id: "coffee", en: "Strong coffee", ar: "قهوة تقيلة" },
  { id: "sweet", en: "Something sweet", ar: "حاجة حلوة" },
  { id: "light", en: "Light bite", ar: "أكلة خفيفة" },
] as const;

function GuestMenu() {
  const { t, L, money, relative } = useI18n();
  const { tableId } = Route.useParams();
  const { v } = Route.useSearch();
  const nav = useNavigate();
  const link = parseGuestLink(tableId, v)!;
  const ctx = useGuestContext(link).data!;
  const [basket, setBasket] = useState<GuestBasket>(() => loadBasket(link));
  useEffect(() => { saveBasket(link, basket); }, [basket]); // eslint-disable-line react-hooks/exhaustive-deps
  const [q, setQ] = useState("");
  const [intent, setIntent] = useState<string | null>(null);
  const [activeCat, setActiveCat] = useState("");
  const [menuPage, setMenuPage] = useState(1);
  const menuTopRef = useRef<HTMLDivElement>(null);
  const PAGE_SIZE = 12;
  const [pick, setPick] = useState<MenuProduct | null>(null);
  const [basketOpen, setBasketOpen] = useState(false);
  const [wifiOpen, setWifiOpen] = useState(false);
  const [ordersOpen, setOrdersOpen] = useState(false);
  const [bump, setBump] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const idemRef = useRef(idem());

  const menuQ = useQuery({ queryKey: ["guest", "menu", link.slug, link.code], queryFn: () => guestApi.menu(link), staleTime: 60_000 });
  const wifiQ = useQuery({ queryKey: ["guest", "wifi", link.slug, link.code], queryFn: () => guestApi.wifi(link), staleTime: 60_000, retry: false });
  const bannersQ = useQuery({ queryKey: ["guest", "banners", link.slug, link.code], queryFn: () => guestApi.banners(link), staleTime: 60_000, retry: false });
  const prompt = PROMPTS.find((p) => p.id === intent);
  const discoveryQ = useQuery({
    queryKey: ["guest", "discovery", link.slug, link.code, intent], enabled: !!prompt, retry: false,
    queryFn: () => guestApi.discovery(link, prompt!.en),
  });

  const all = useMemo(() => (menuQ.data?.items ?? []).map(toMenuProduct), [menuQ.data]);
  const cats = useMemo(() => {
    const seen = new Map<string, string>();
    for (const p of all) seen.set(p.parentCategoryId ?? p.categoryId, p.parentCategoryName ?? p.categoryName ?? "");
    return [...seen.entries()].map(([id, name]) => ({ id, name }));
  }, [all]);
  const topCat = (p: MenuProduct) => p.parentCategoryId ?? p.categoryId;
  const wifi = wifiQ.data;
  const paidWifi = wifi?.policy.toLowerCase() === "paid";
  const pkgs = paidWifi ? wifi?.packages ?? [] : [];
  const myOrders = loadMyOrders(link);
  const statusQs = useQueries({
    queries: myOrders.map((o) => ({
      queryKey: ["guest", "order", link.slug, o.publicReference], enabled: ordersOpen, retry: false,
      queryFn: () => guestApi.order(link.slug, o.publicReference),
    })),
  });
  const activeOrders = myOrders.filter((o) => !["served", "rejected", "cancelled", "expired"].includes(normalizeStatus(o.status)));

  const filtered = intent
    ? (discoveryQ.data?.items ?? []).map((d) => all.find((p) => p.id === d.id)).filter((p): p is MenuProduct => !!p)
    : all.filter((p) => !q || `${p.name} ${p.description ?? ""}`.toLowerCase().includes(q.toLowerCase()));
  const browsingList = useMemo(
    () => (activeCat ? all.filter((p) => topCat(p) === activeCat) : all),
    [all, activeCat],
  );
  const displayList = q || intent ? filtered : browsingList;
  const totalPages = Math.max(1, Math.ceil(displayList.length / PAGE_SIZE));
  const currentPage = Math.min(menuPage, totalPages);
  const pageStart = (currentPage - 1) * PAGE_SIZE;
  const pageItems = displayList.slice(pageStart, pageStart + PAGE_SIZE);
  const goToPage = (next: number) => {
    const clamped = Math.max(1, Math.min(totalPages, next));
    setMenuPage(clamped);
    menuTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const lines = basket.lines.map((l) => ({ l, p: all.find((x) => x.id === l.productId) })).filter((x): x is { l: BasketLine; p: MenuProduct } => !!x.p);
  const wifiPkg = pkgs.find((p) => p.name === basket.wifiName);
  const count = lines.reduce((s, x) => s + x.l.qty, 0) + (wifiPkg ? 1 : 0);
  const total = lines.reduce((s, x) => s + lineUnitPrice(x.p, x.l.sizeId, x.l.addOnIds) * x.l.qty, 0) + num(wifiPkg?.price);

  useEffect(() => {
    setMenuPage(1);
  }, [q, intent, activeCat]);

  const add = (l: Omit<BasketLine, "key">) => {
    setBasket((b) => ({ ...b, lines: [...b.lines, { ...l, key: idem() }] }));
    setBump((x) => x + 1); setPick(null);
    toast.success(t("Added to your order", "تمت الإضافة لطلبك"), { duration: 1500 });
  };
  const gapToast = (what: string) => toast.info(t(`${what} isn't available in the backend yet — please ask a staff member.`, `${what} غير متاح في الباك إند بعد — من فضلك اطلب أحد الموظفين.`));

  const submit = async () => {
    if (submitting) return;
    const name = basket.guestName.trim();
    if (!name || /\d/.test(name)) { setError(t("Please enter your name (no numbers) so the café knows whose order this is.", "من فضلك اكتب اسمك (بدون أرقام) عشان المقهى يعرف الطلب ده لمين.")); return; }
    if (!lines.length) { setError(t("Add at least one item.", "أضف صنفًا واحدًا على الأقل.")); return; }
    setSubmitting(true); setError("");
    try {
      const r = await guestApi.submitOrder(link, {
        code: link.code,
        serviceType: "DineIn",
        guestDisplayName: name,
        expectedTotal: lines.reduce((s, x) => s + lineUnitPrice(x.p, x.l.sizeId, x.l.addOnIds) * x.l.qty, 0),
        lines: lines.map(({ l, p }) => ({
          productId: l.productId,
          sizeId: l.sizeId,
          addonIds: l.addOnIds,
          quantity: l.qty,
          expectedUnitPrice: num(p.sizes.find((s) => s.id === l.sizeId)?.price),
          expectedAddonPrices: l.addOnIds.map((id) => num(p.addons.find((a) => a.id === id)?.price)),
          wifiPackageId: null,
        })),
      }, idemRef.current, deviceId());
      rememberOrder(link, { publicReference: r.publicReference, orderNumber: num(r.orderNumber), totalAmount: num(r.totalAmount), submittedAt: new Date().toISOString(), status: r.status });
      if (wifiPkg) toast.warning(t("WiFi packages can't be added to the order yet — ask a staff member.", "باقات الواي فاي لا يمكن إضافتها للطلب بعد — اطلب أحد الموظفين."));
      setBasket((b) => ({ ...b, lines: [], wifiName: null }));
      idemRef.current = idem();
      setBasketOpen(false);
      nav({ to: "/t/$tableId/order/$orderId", params: { tableId, orderId: r.publicReference }, search: { v } });
    } catch (e) {
      setError(e instanceof Error ? e.message : t("Something went wrong", "حدث خطأ"));
    } finally { setSubmitting(false); }
  };

  const ProductRow = ({ p }: { p: MenuProduct }) => (
    <li>
      <button onClick={() => setPick(p)} className="press flex w-full items-center gap-3 rounded-2xl p-2 text-start transition-colors hover:bg-tint">
        <div className="min-w-0 flex-1">
          <p className="font-bold leading-snug">{p.name}</p>
          {p.description && <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{p.description}</p>}
          <div className="mt-1.5 flex items-center gap-2"><span className="num font-bold text-secondary">{money(productPrice(p))}</span>{p.tags.includes("popular") && <span className="rounded-full bg-chip px-2 py-0.5 text-[10px] font-bold text-primary">{t("Popular", "الأكثر طلبًا")}</span>}</div>
        </div>
        <div className="relative size-24 shrink-0 overflow-hidden rounded-2xl bg-muted">
          {p.imageUrl && <img src={p.imageUrl} alt="" loading="lazy" className="h-full w-full object-cover" />}
          <span className="absolute bottom-1.5 end-1.5 grid size-8 place-items-center rounded-full bg-card text-primary shadow-card"><Plus className="size-4" /></span>
        </div>
      </button>
    </li>
  );

  return (
    <GuestFrame cafeName={ctx.cafeName} tableNumber={num(ctx.tableNumber)} right={myOrders.length > 0 ? <button onClick={() => setOrdersOpen(true)} className="press relative grid size-10 place-items-center rounded-xl hover:bg-accent" aria-label={t("My orders", "طلباتي")}><ClipboardList className="size-5" />{activeOrders.length > 0 && <span className="num absolute -top-0.5 end-0 grid size-4 place-items-center rounded-full bg-secondary text-[10px] font-bold text-secondary-foreground">{activeOrders.length}</span>}</button> : undefined}>
      <div className="page-enter pb-32">
        <section className="relative overflow-hidden bg-espresso-gradient px-5 pb-6 pt-5 text-on-dark">
          <p className="font-script text-2xl text-sand">{t("Welcome", "أهلًا بك")}</p>
          <h1 className="text-2xl font-bold">{ctx.cafeName}</h1>
          <p className="mt-1 text-sm opacity-75">{ctx.branchName} · {t("Order from your table, pay your way.", "اطلب من طاولتك وادفع بطريقتك.")}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {wifi && (paidWifi
              ? pkgs.length > 0 && <button onClick={() => setBasketOpen(true)} className="press inline-flex items-center gap-1.5 rounded-full bg-on-dark/10 px-3 py-1.5 text-xs font-semibold"><Wifi className="size-3.5" />{t(`WiFi from ${money(Math.min(...pkgs.map((p) => num(p.price))))}`, `واي فاي من ${money(Math.min(...pkgs.map((p) => num(p.price))))}`)}</button>
              : <button onClick={() => setWifiOpen(true)} className="press inline-flex items-center gap-1.5 rounded-full bg-on-dark/10 px-3 py-1.5 text-xs font-semibold"><Wifi className="size-3.5" />{t("Free WiFi", "واي فاي مجاني")}</button>)}
            <button onClick={() => gapToast(t("Call waiter", "نداء الموظف"))} className="press inline-flex items-center gap-1.5 rounded-full bg-on-dark/10 px-3 py-1.5 text-xs font-semibold"><BellRing className="size-3.5" />{t("Call waiter", "نادي الموظف")}</button>
            <button onClick={() => gapToast(t("Request bill", "طلب الفاتورة"))} className="press inline-flex items-center gap-1.5 rounded-full bg-on-dark/10 px-3 py-1.5 text-xs font-semibold"><Receipt className="size-3.5" />{t("Request bill", "اطلب الفاتورة")}</button>
            {activeOrders[0] && <Link to="/t/$tableId/order/$orderId" params={{ tableId, orderId: activeOrders[0].publicReference }} search={{ v }} className="press inline-flex items-center gap-1.5 rounded-full bg-sand px-3 py-1.5 text-xs font-bold text-primary"><ClipboardList className="size-3.5" />{t(`Track order #${activeOrders[0].orderNumber}`, `تتبع الطلب #${activeOrders[0].orderNumber}`)}</Link>}
          </div>
        </section>

        {(bannersQ.data ?? []).length > 0 && (
          <section className="space-y-2 px-4 pt-4" aria-label={t("Offers", "العروض")}>
            {bannersQ.data!.map((b, i) => (
              <div key={i} className="overflow-hidden rounded-2xl bg-tint">
                {b.imagePath && <img src={b.imagePath} alt="" className="aspect-[16/6] w-full object-cover" />}
                <div className="p-4"><p className="font-bold">{b.title}</p><p className="text-sm text-muted-foreground">{b.text}</p></div>
              </div>
            ))}
          </section>
        )}

        <div className="sticky top-[65px] z-20 space-y-3 border-b bg-background/95 px-4 pb-3 pt-3 backdrop-blur">
          <div className="relative"><Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("Search the menu", "ابحث في القائمة")} className="h-11 rounded-full ps-9" aria-label={t("Search the menu", "ابحث في القائمة")} />{q && <button onClick={() => setQ("")} className="absolute end-3 top-1/2 -translate-y-1/2" aria-label={t("Clear", "مسح")}><X className="size-4" /></button>}</div>
          {!q && !intent && (
            <nav className="-mx-4 flex gap-2 overflow-x-auto px-4" aria-label={t("Categories", "التصنيفات")}>
              <button
                type="button"
                onClick={() => { setActiveCat(""); menuTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }); }}
                className={cn("shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition-colors", activeCat === "" ? "bg-primary text-primary-foreground" : "bg-muted")}
              >
                {t("All", "الكل")}
              </button>
              {cats.map((c) => (
                <button
                  type="button"
                  key={c.id}
                  onClick={() => { setActiveCat(c.id); menuTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }); }}
                  className={cn("shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition-colors", activeCat === c.id ? "bg-primary text-primary-foreground" : "bg-muted")}
                >
                  {c.name}
                </button>
              ))}
            </nav>
          )}
        </div>

        <section className="px-4 pt-4" aria-label={t("Smart suggestions", "اقتراحات ذكية")}>
          <div className="mb-2 flex items-center gap-2"><Sparkles className="size-4 text-secondary" /><p className="text-sm font-bold">{t("What are you in the mood for?", "مزاجك إيه النهارده؟")}</p></div>
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
            {PROMPTS.map((p) => <button key={p.id} onClick={() => setIntent(intent === p.id ? null : p.id)} aria-pressed={intent === p.id} className={cn("press shrink-0 rounded-full border px-3.5 py-1.5 text-sm transition-colors", intent === p.id ? "border-secondary bg-chip font-semibold" : "bg-card")}>{L(p)}</button>)}
          </div>
        </section>

        <div ref={menuTopRef} className="scroll-mt-44 px-3 pt-4">
          {menuQ.isLoading ? <p className="px-2 py-10 text-center text-sm text-muted-foreground">{t("Loading menu…", "جارٍ تحميل القائمة…")}</p>
          : menuQ.isError ? <p role="alert" className="mx-2 rounded-2xl bg-danger-soft p-4 text-sm text-destructive">{(menuQ.error as Error).message}</p>
          : (
            <>
              {(q || intent) && (
                <p className="px-2 pb-2 text-sm text-muted-foreground">
                  {prompt ? t(`Suggestions for "${prompt.en}" based on this menu`, `اقتراحات "${prompt.ar}" من هذه القائمة`) : t(`${displayList.length} results`, `${displayList.length} نتيجة`)}
                </p>
              )}
              {intent && discoveryQ.isLoading ? <p className="px-2 py-10 text-center text-sm text-muted-foreground">{t("Thinking…", "جارٍ التفكير…")}</p>
              : pageItems.length ? (
                <>
                  {!q && !intent && activeCat && (
                    <h2 className="px-2 pb-2 text-lg font-bold">{cats.find((c) => c.id === activeCat)?.name}</h2>
                  )}
                  <ul className="space-y-1">{pageItems.map((p) => <ProductRow key={p.id} p={p} />)}</ul>
                  {totalPages > 1 && (
                    <nav className="mt-5 flex flex-col items-center gap-2.5 px-2" aria-label={t("Menu pages", "صفحات القائمة")}>
                      <div className="flex items-center gap-1.5">
                        <Button
                          variant="outline"
                          size="icon-sm"
                          className="rounded-full"
                          disabled={currentPage <= 1}
                          onClick={() => goToPage(currentPage - 1)}
                          aria-label={t("Previous page", "الصفحة السابقة")}
                        >
                          <ChevronLeft className="flip-rtl" />
                        </Button>
                        {Array.from({ length: totalPages }, (_, idx) => idx + 1)
                          .filter((pg) => pg === 1 || pg === totalPages || Math.abs(pg - currentPage) <= 1)
                          .reduce<(number | "ellipsis")[]>((acc, pg, idx, arr) => {
                            if (idx > 0 && pg - arr[idx - 1]! > 1) acc.push("ellipsis");
                            acc.push(pg);
                            return acc;
                          }, [])
                          .map((item, idx) =>
                            item === "ellipsis" ? (
                              <span key={`e-${idx}`} className="px-1 text-xs text-muted-foreground">…</span>
                            ) : (
                              <button
                                key={item}
                                type="button"
                                onClick={() => goToPage(item)}
                                aria-current={item === currentPage ? "page" : undefined}
                                className={cn(
                                  "press num grid size-8 place-items-center rounded-full text-xs font-bold transition-colors",
                                  item === currentPage
                                    ? "bg-primary text-primary-foreground shadow-card"
                                    : "bg-muted text-foreground hover:bg-chip",
                                )}
                              >
                                {item}
                              </button>
                            ),
                          )}
                        <Button
                          variant="outline"
                          size="icon-sm"
                          className="rounded-full"
                          disabled={currentPage >= totalPages}
                          onClick={() => goToPage(currentPage + 1)}
                          aria-label={t("Next page", "الصفحة التالية")}
                        >
                          <ChevronRight className="flip-rtl" />
                        </Button>
                      </div>
                      <p className="num text-xs text-muted-foreground">
                        {t(
                          `Showing ${pageStart + 1}–${Math.min(pageStart + PAGE_SIZE, displayList.length)} of ${displayList.length} items`,
                          `عرض ${pageStart + 1}–${Math.min(pageStart + PAGE_SIZE, displayList.length)} من ${displayList.length} صنف`,
                        )}
                      </p>
                    </nav>
                  )}
                </>
              ) : <p className="px-2 py-10 text-center text-sm text-muted-foreground">{t("Nothing matches — try another word.", "لا توجد نتائج — جرب كلمة أخرى.")}</p>}
            </>
          )}
          <p className="px-2 pb-4 pt-6 text-center text-xs text-muted-foreground">{t("Prices in EGP. Ask our staff about allergens.", "الأسعار بالجنيه المصري. اسأل فريقنا عن مسببات الحساسية.")}</p>
        </div>
      </div>

      {count > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-xl p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <button onClick={() => setBasketOpen(true)} className="press row-in flex w-full items-center gap-3 rounded-2xl bg-primary px-5 py-4 text-primary-foreground shadow-pop">
            <span key={bump} className="bump num grid size-8 place-items-center rounded-full bg-sand text-sm font-bold text-primary">{count}</span>
            <span className="flex-1 text-start font-bold">{t("View order", "عرض الطلب")}</span>
            <span className="num font-bold">{money(total)}</span>
          </button>
        </div>
      )}

      <Sheet open={!!pick} onOpenChange={(o) => !o && setPick(null)}>
        <SheetContent side="bottom" className="mx-auto max-h-[92vh] max-w-xl overflow-y-auto rounded-t-3xl px-4 pb-6 pt-8">
          <SheetTitle className="sr-only">{pick?.name ?? ""}</SheetTitle>
          {pick && <CustomizerBody key={pick.id} product={pick} onAdd={add} />}
        </SheetContent>
      </Sheet>

      <Sheet open={basketOpen} onOpenChange={setBasketOpen}>
        <SheetContent side="bottom" className="mx-auto flex max-h-[92vh] max-w-xl flex-col gap-0 rounded-t-3xl p-0">
          <SheetHeader className="border-b px-5 py-4 text-start"><SheetTitle>{t("Your order", "طلبك")}</SheetTitle><SheetDescription>{t("Table", "طاولة")} <span className="num">{num(ctx.tableNumber)}</span> · {ctx.branchName}</SheetDescription></SheetHeader>
          <div className="flex-1 overflow-y-auto px-5 py-4">
            {lines.length === 0 && !wifiPkg ? <p className="py-8 text-center text-sm text-muted-foreground">{t("Your order is empty.", "طلبك فارغ.")}</p> : (
              <ul className="divide-y">
                {lines.map(({ l, p }) => {
                  const size = p.sizes.find((x) => x.id === l.sizeId);
                  return (
                    <li key={l.key} className="row-in flex items-center gap-3 py-3">
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold">{p.name}</p>
                        <p className="text-xs text-muted-foreground">{[size?.name, ...p.addons.filter((a) => l.addOnIds.includes(a.id)).map((a) => a.name)].filter(Boolean).join(" · ")}</p>
                        {l.note && <p className="text-xs italic text-muted-foreground">“{l.note}”</p>}
                      </div>
                      <div className="flex items-center rounded-full border"><button className="press grid size-9 place-items-center" onClick={() => setBasket((b) => ({ ...b, lines: b.lines.map((x) => (x.key === l.key ? { ...x, qty: x.qty - 1 } : x)).filter((x) => x.qty > 0) }))} aria-label={t("Decrease", "تقليل")}>{l.qty === 1 ? <Trash2 className="size-4" /> : <Minus className="size-4" />}</button><span className="num w-6 text-center text-sm font-bold">{l.qty}</span><button className="press grid size-9 place-items-center" onClick={() => setBasket((b) => ({ ...b, lines: b.lines.map((x) => (x.key === l.key ? { ...x, qty: Math.min(20, x.qty + 1) } : x)) }))} aria-label={t("Increase", "زيادة")}><Plus className="size-4" /></button></div>
                      <span className="num w-20 text-end font-bold">{money(lineUnitPrice(p, l.sizeId, l.addOnIds) * l.qty)}</span>
                    </li>
                  );
                })}
              </ul>
            )}
            {pkgs.length > 0 && (
              <div className="mt-4 rounded-2xl bg-tint p-4">
                <p className="flex items-center gap-2 text-sm font-bold"><Wifi className="size-4 text-secondary" />{t("Add WiFi access", "أضف دخول الواي فاي")}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">{t("Your unique token appears on your receipt once the bill is fully paid.", "يظهر كودك الفريد على الإيصال بعد سداد الفاتورة بالكامل.")}</p>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  {pkgs.map((w) => { const on = basket.wifiName === w.name; return <button key={w.name} onClick={() => setBasket((b) => ({ ...b, wifiName: on ? null : w.name }))} aria-pressed={on} className={cn("press rounded-xl border bg-card p-2.5 text-center text-xs transition-colors", on && "border-secondary bg-chip font-bold")}>{w.name}<span className="num mt-0.5 block font-bold">{money(num(w.price))}</span></button>; })}
                </div>
              </div>
            )}
            <div className="mt-4">
              <label className="text-sm font-bold" htmlFor="guest-name">{t("Your name", "اسمك")}</label>
              <Input id="guest-name" value={basket.guestName} maxLength={64} onChange={(e) => { setBasket((b) => ({ ...b, guestName: e.target.value })); setError(""); }} placeholder={t("e.g. Ahmed", "مثال: أحمد")} className="mt-1.5" />
              <p className="mt-1 text-xs text-muted-foreground">{t("Shown on your ticket and bill. No account is created.", "يظهر على تذكرتك وفاتورتك. لا يتم إنشاء حساب.")}</p>
            </div>
            <p className="mt-4 text-xs text-muted-foreground">{t("Once submitted, orders can't be edited or cancelled from your phone. Want more later? Just place another order.", "بعد الإرسال لا يمكن تعديل الطلب أو إلغاؤه من هاتفك. تريد المزيد لاحقًا؟ أرسل طلبًا جديدًا.")}</p>
            {error && <p role="alert" className="row-in mt-3 rounded-xl bg-danger-soft p-3 text-sm text-destructive">{error}</p>}
          </div>
          <div className="border-t px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <div className="mb-3 flex items-center justify-between"><span className="text-muted-foreground">{t("Total", "الإجمالي")}</span><span className="num text-xl font-bold">{money(total)}</span></div>
            <Button size="xl" className="w-full" disabled={submitting || count === 0} onClick={() => void submit()}>{submitting ? t("Sending…", "جارٍ الإرسال…") : t("Send order to the café", "أرسل الطلب للمقهى")}</Button>
          </div>
        </SheetContent>
      </Sheet>

      <Sheet open={wifiOpen} onOpenChange={setWifiOpen}>
        <SheetContent side="bottom" className="mx-auto max-w-xl rounded-t-3xl px-5 pb-8 pt-8 text-center">
          <SheetTitle>{t("Free WiFi", "واي فاي مجاني")}</SheetTitle>
          {wifi?.network ? (
            <>
              <div className="mt-4 flex justify-center"><QrCode value={`WIFI:T:${wifi.network.security || "WPA"};S:${wifi.network.ssid};P:${wifi.network.password ?? ""};;`} size={170} /></div>
              <p className="mt-4 text-sm text-muted-foreground">{t("Scan with your camera, or join manually:", "امسح بالكاميرا أو اتصل يدويًا:")}</p>
              <div className="mx-auto mt-3 max-w-xs space-y-2 text-start text-sm">
                <div className="flex justify-between rounded-xl bg-muted p-3"><span>{t("Network", "الشبكة")}</span><b dir="ltr">{wifi.network.ssid}</b></div>
                {wifi.network.password && <button onClick={() => { navigator.clipboard?.writeText(wifi.network!.password!); toast.success(t("Password copied", "تم نسخ كلمة المرور")); }} className="press flex w-full items-center justify-between rounded-xl bg-muted p-3"><span>{t("Password", "كلمة المرور")}</span><b className="flex items-center gap-2" dir="ltr">{wifi.network.password}<Copy className="size-3.5" /></b></button>}
              </div>
            </>
          ) : <p className="mt-4 text-sm text-muted-foreground">{t("WiFi details aren't available right now — ask a staff member.", "تفاصيل الواي فاي غير متاحة حاليًا — اطلب أحد الموظفين.")}</p>}
        </SheetContent>
      </Sheet>

      <Sheet open={ordersOpen} onOpenChange={setOrdersOpen}>
        <SheetContent side="bottom" className="mx-auto max-h-[80vh] max-w-xl overflow-y-auto rounded-t-3xl px-5 pb-8 pt-6">
          <SheetHeader className="px-0 text-start"><SheetTitle>{t("My orders at this table", "طلباتي على هذه الطاولة")}</SheetTitle></SheetHeader>
          <ul className="mt-3 space-y-2">{myOrders.map((o, i) => {
            const liveStatus = statusQs[i]?.data?.status ?? o.status;
            return <li key={o.publicReference}><Link to="/t/$tableId/order/$orderId" params={{ tableId, orderId: o.publicReference }} search={{ v }} className="press flex items-center gap-3 rounded-2xl border p-3"><ShoppingBag className="size-5 text-secondary" /><div className="flex-1"><p className="font-semibold">#{o.orderNumber} · <span className="num">{money(o.totalAmount)}</span></p><p className="text-xs text-muted-foreground">{relative(o.submittedAt)}</p></div><StatusBadge status={normalizeStatus(liveStatus)} /></Link></li>;
          })}</ul>
        </SheetContent>
      </Sheet>
    </GuestFrame>
  );
}
