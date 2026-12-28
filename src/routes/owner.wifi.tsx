import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  Copy,
  Pencil,
  Plus,
  QrCode as QrIcon,
  RefreshCw,
  Ticket,
  Trash2,
  Wifi,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeader, Section } from "@/components/app/PageHeader";
import { Field } from "@/components/app/Field";
import { StatusBadge } from "@/components/app/StatusBadge";
import { EmptyState } from "@/components/app/EmptyState";
import { SearchInput } from "@/components/app/SearchInput";
import { ConfirmDialog } from "@/components/app/ConfirmDialog";
import { QrCode } from "@/components/app/QrCard";
import { StatCard } from "@/components/app/StatCard";
import { QueryState } from "@/components/owner/QueryState";
import { useOwnerScope } from "@/components/owner/scope";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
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
  statusLabel,
  tget,
  tpost,
  tput,
  useTMutation,
  useTQuery,
  type Num,
} from "@/components/owner/api";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/owner/wifi")({ component: WifiPage });

interface WifiPackage {
  id: string;
  name: string;
  durationMinutes: Num;
  speedMbps?: Num | null;
  dataMode: string;
  quotaMb?: Num | null;
  price: Num;
  sortOrder: Num;
  status: string;
  concurrencyToken?: string;
}
interface WifiSettings {
  policy: string;
  concurrencyToken: string;
  networks: { branchId: string; ssid: string; security: string; password?: string | null }[];
}
interface Issued {
  packageId: string;
  packageName: string;
  durationMinutes: Num;
  orderNumber: Num;
  orderReference: string;
  issuedAt?: string | null;
  code?: string | null;
  status: string;
}
const invalidateWifi = [
  ["owner", "wifi-settings"],
  ["owner", "wifi-packages"],
  ["owner", "wifi-issued"],
  ["owner", "wifi-voucher-summary"],
];

function WifiPage() {
  const { t, money, num, dateTime } = useI18n();
  const { branches, branchId } = useOwnerScope();
  const settingsQ = useTQuery<WifiSettings>(["owner", "wifi-settings"], tget("/wifi/settings"));
  const packagesQ = useTQuery<WifiPackage[]>(["owner", "wifi-packages"], () =>
    listAll<WifiPackage>("/wifi/packages"),
  );
  const issuedQ = useTQuery<Issued[]>(["owner", "wifi-issued", branchId ?? "all"], () =>
    listAll<Issued>("/wifi/issued", branchId ? { BranchId: branchId } : {}),
  );
  const [edit, setEdit] = useState<{ p: Partial<WifiPackage>; isNew: boolean } | null>(null);
  const [del, setDel] = useState<WifiPackage | null>(null);
  const [vouchersFor, setVouchersFor] = useState<WifiPackage | null>(null);
  const [q, setQ] = useState("");
  const policy = settingsQ.data?.policy ?? "Free";
  const setPolicy = useTMutation(
    (next: string) =>
      tput("/wifi/settings", { policy: next, concurrencyToken: settingsQ.data!.concurrencyToken }),
    { invalidate: invalidateWifi },
  );
  const lifecycle = useTMutation(
    async ({ p, action }: { p: WifiPackage; action: "deactivate" | "reactivate" }) => {
      const detail = await tapi<WifiPackage>(`/wifi/packages/${p.id}`);
      return tpost(`/wifi/packages/${p.id}/${action}`, {
        concurrencyToken: detail.concurrencyToken,
      });
    },
    { invalidate: invalidateWifi, success: t("Package updated", "تم تحديث الباقة") },
  );
  const packages = (packagesQ.data ?? []).slice().sort((a, b) => n(a.sortOrder) - n(b.sortOrder));
  const issued = (issuedQ.data ?? []).filter(
    (x) =>
      !q ||
      `${x.code ?? ""} ${n(x.orderNumber)} ${x.packageName}`
        .toLowerCase()
        .includes(q.toLowerCase()),
  );

  return (
    <>
      <PageHeader
        title={t("WiFi", "الواي فاي")}
        description={t(
          "Offer free WiFi with a QR, or sell paid packages that issue a unique voucher after payment.",
          "قدّم واي فاي مجانيًا بكود QR، أو بِع باقات مدفوعة تصدر قسيمة فريدة بعد الدفع.",
        )}
      />
      <QueryState
        isLoading={settingsQ.isLoading}
        error={settingsQ.error}
        refetch={() => void settingsQ.refetch()}
        rows={2}
      >
        <div className="mb-6 grid gap-4 md:grid-cols-2">
          {(
            [
              [
                "Free",
                t("Free WiFi", "واي فاي مجاني"),
                t("Guests join with a WiFi QR code.", "ينضم الضيوف بكود QR للواي فاي."),
              ],
              [
                "Paid",
                t("Paid WiFi packages", "باقات واي فاي مدفوعة"),
                t(
                  "Guests add a package to their order; voucher issued once fully paid.",
                  "يضيف الضيف باقة لطلبه؛ وتصدر القسيمة بعد السداد الكامل.",
                ),
              ],
            ] as const
          ).map(([value, title, desc]) => (
            <button
              key={value}
              disabled={setPolicy.isPending}
              onClick={() =>
                setPolicy.mutate(value, {
                  onSuccess: () =>
                    toast.success(
                      value === "Free"
                        ? t(
                            "Free WiFi enabled — guests see the WiFi QR",
                            "تم تفعيل الواي فاي المجاني — يرى الضيوف كود QR",
                          )
                        : t(
                            "Paid WiFi enabled — packages appear in the guest menu",
                            "تم تفعيل الباقات المدفوعة — تظهر في قائمة الضيف",
                          ),
                    ),
                })
              }
              className={cn(
                "surface-card p-5 text-start transition-shadow",
                policy === value && "ring-2 ring-secondary",
              )}
              aria-pressed={policy === value}
            >
              <span className="flex items-center gap-2 font-bold">
                <Wifi className="size-5 text-secondary" />
                {title}
                {policy === value && <StatusBadge status="active" label={t("Current", "الحالي")} />}
              </span>
              <span className="mt-1 block text-sm text-muted-foreground">{desc}</span>
            </button>
          ))}
        </div>
      </QueryState>

      <div className="grid gap-6 xl:grid-cols-2">
        <Section
          icon={QrIcon}
          title={t("Branch WiFi networks", "شبكات واي فاي الفروع")}
          description={t(
            "SSID and password guests use, with a join QR per branch.",
            "اسم الشبكة وكلمة المرور للضيوف، مع كود QR للانضمام لكل فرع.",
          )}
        >
          <div className="space-y-4">
            {branches.map((b) => (
              <BranchNetwork
                key={b.id}
                branchId={b.id}
                branchName={b.name}
                network={settingsQ.data?.networks.find((x) => x.branchId === b.id)}
              />
            ))}
            {branches.length === 0 && (
              <p className="text-sm text-muted-foreground">
                {t("Add a branch first.", "أضف فرعًا أولًا.")}
              </p>
            )}
          </div>
        </Section>

        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4">
            <StatCard
              icon={Ticket}
              label={t("Vouchers issued", "قسائم صادرة")}
              value={issuedQ.data?.length ?? 0}
              format={(x) => num(x)}
            />
            <StatCard
              icon={Wifi}
              label={t("Packages", "الباقات")}
              value={packages.filter((p) => statusKey(p.status) === "active").length}
              format={(x) => num(x)}
              sub={t("active", "مفعّلة")}
            />
          </div>
          <Section
            title={t("Packages", "الباقات")}
            actions={
              <Button
                size="sm"
                onClick={() =>
                  setEdit({
                    p: {
                      name: "",
                      durationMinutes: 60,
                      price: 0,
                      sortOrder: packages.length + 1,
                      dataMode: "Unlimited",
                    },
                    isNew: true,
                  })
                }
              >
                <Plus />
                {t("Add package", "إضافة باقة")}
              </Button>
            }
          >
            <QueryState
              isLoading={packagesQ.isLoading}
              error={packagesQ.error}
              refetch={() => void packagesQ.refetch()}
              rows={2}
            >
              {packages.length === 0 ? (
                <EmptyState icon={Wifi} title={t("No packages yet", "لا توجد باقات بعد")} />
              ) : (
                <ul className="divide-y divide-border">
                  {packages.map((p) => {
                    const active = statusKey(p.status) === "active";
                    const hours =
                      n(p.durationMinutes) >= 60
                        ? `${Math.round(n(p.durationMinutes) / 60)} ${t("h", "ساعة")}`
                        : `${n(p.durationMinutes)} ${t("min", "دقيقة")}`;
                    return (
                      <li
                        key={p.id}
                        className={cn(
                          "flex flex-wrap items-center gap-3 py-3 text-sm",
                          !active && "opacity-70",
                        )}
                      >
                        <div className="min-w-0 flex-1">
                          <p className="font-bold">{p.name}</p>
                          <p className="num text-xs text-muted-foreground">
                            {hours}
                            {p.speedMbps != null && <> · {num(n(p.speedMbps))} Mbps</>}
                            {p.quotaMb != null && <> · {num(n(p.quotaMb))} MB</>} · {p.dataMode}
                          </p>
                        </div>
                        <span className="num font-bold text-secondary">{money(n(p.price))}</span>
                        <label className="flex items-center gap-1.5 text-xs">
                          <Switch
                            className="scale-75"
                            checked={active}
                            disabled={lifecycle.isPending}
                            onCheckedChange={(v) =>
                              lifecycle.mutate({ p, action: v ? "reactivate" : "deactivate" })
                            }
                          />
                          {t("Active", "مفعّلة")}
                        </label>
                        <Button size="sm" variant="ghost" onClick={() => setVouchersFor(p)}>
                          <Ticket />
                          {t("Vouchers", "القسائم")}
                        </Button>
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          onClick={() => setEdit({ p, isNew: false })}
                          aria-label={t("Edit", "تعديل")}
                        >
                          <Pencil />
                        </Button>
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          className="text-destructive"
                          onClick={() => setDel(p)}
                          aria-label={t("Deactivate", "إيقاف")}
                        >
                          <Trash2 />
                        </Button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </QueryState>
          </Section>
        </div>
      </div>

      <Section
        className="mt-6"
        title={t("Issued vouchers", "القسائم الصادرة")}
        description={t(
          "Latest issued WiFi vouchers and their status.",
          "أحدث قسائم الواي فاي الصادرة وحالتها.",
        )}
        actions={
          <SearchInput
            value={q}
            onChange={setQ}
            placeholder={t("Find voucher or order #…", "ابحث عن قسيمة أو رقم طلب…")}
            className="sm:w-64"
          />
        }
      >
        <QueryState
          isLoading={issuedQ.isLoading}
          error={issuedQ.error}
          refetch={() => void issuedQ.refetch()}
          rows={2}
        >
          {issued.length === 0 ? (
            <EmptyState icon={Ticket} title={t("No vouchers found", "لا توجد قسائم")} />
          ) : (
            <ul className="divide-y divide-border">
              {issued.slice(0, 30).map((x, i) => (
                <li
                  key={`${x.orderReference}-${i}`}
                  className="flex flex-wrap items-center gap-3 py-3 text-sm"
                >
                  <code className="num font-mono font-bold tracking-widest" dir="ltr">
                    {x.code ?? "—"}
                  </code>
                  <span className="flex-1">
                    {x.packageName} · {t("Order", "طلب")} #{n(x.orderNumber)}
                  </span>
                  {x.issuedAt && (
                    <span className="num text-xs text-muted-foreground">
                      {dateTime(x.issuedAt)}
                    </span>
                  )}
                  <StatusBadge status={statusKey(x.status)} label={statusLabel(x.status, t)} />
                </li>
              ))}
            </ul>
          )}
        </QueryState>
      </Section>

      <PackageDialog edit={edit} onClose={() => setEdit(null)} />
      <VouchersDialog pkg={vouchersFor} onClose={() => setVouchersFor(null)} />
      <ConfirmDialog
        open={!!del}
        onOpenChange={(o) => !o && setDel(null)}
        destructive
        title={t("Deactivate this package?", "إيقاف هذه الباقة؟")}
        description={t(
          "Already-issued vouchers stay valid. Packages can't be hard-deleted.",
          "القسائم الصادرة تظل صالحة. لا يمكن حذف الباقات نهائيًا.",
        )}
        confirmLabel={t("Deactivate", "إيقاف")}
        onConfirm={() => {
          if (del) lifecycle.mutate({ p: del, action: "deactivate" });
        }}
      />
    </>
  );
}

function BranchNetwork({
  branchId,
  branchName,
  network,
}: {
  branchId: string;
  branchName: string;
  network?: { ssid: string; security: string; password?: string | null };
}) {
  const { t } = useI18n();
  const [ssid, setSsid] = useState("");
  const [security, setSecurity] = useState("WPA2");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  useEffect(() => {
    setSsid(network?.ssid ?? "");
    setSecurity(network?.security ?? "WPA2");
    setPassword(network?.password ?? "");
  }, [network?.ssid, network?.security, network?.password]);
  const qrQ = useTQuery<{ path: string; url: string }>(
    ["owner", "wifi-qr", branchId],
    tget(`/branches/${branchId}/wifi/qr`),
  );
  const save = useTMutation(
    () =>
      tput(`/branches/${branchId}/wifi/network`, {
        ssid: ssid.trim() || null,
        security,
        password: password || null,
      }),
    { invalidate: invalidateWifi, success: t("WiFi network saved", "تم حفظ شبكة الواي فاي") },
  );
  const regen = useTMutation(() => tpost(`/branches/${branchId}/wifi/qr/regenerate`), {
    invalidate: [["owner", "wifi-qr", branchId]],
    success: t("WiFi QR regenerated", "تمت إعادة إصدار كود QR"),
  });
  const link = qrQ.data?.url || (qrQ.data?.path ? `${window.location.origin}${qrQ.data.path}` : "");
  return (
    <div className="rounded-2xl border p-4">
      <p className="mb-3 font-bold">{branchName}</p>
      <div className="flex flex-col gap-4 sm:flex-row">
        <div className="flex flex-col items-center gap-2">
          {link ? (
            <QrCode value={link} size={110} />
          ) : (
            <div className="skeleton-shimmer size-[134px] rounded-2xl" />
          )}
          <div className="flex gap-1">
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label={t("Copy link", "نسخ الرابط")}
              disabled={!link}
              onClick={() => {
                navigator.clipboard?.writeText(link);
                toast.success(t("Link copied", "تم نسخ الرابط"));
              }}
            >
              <Copy />
            </Button>
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label={t("Regenerate QR", "إعادة إصدار QR")}
              disabled={regen.isPending}
              onClick={() => regen.mutate(undefined)}
            >
              <RefreshCw />
            </Button>
          </div>
        </div>
        <div className="min-w-0 flex-1 space-y-3">
          <Field label={t("Network name (SSID)", "اسم الشبكة (SSID)")} error={err}>
            <Input dir="ltr" value={ssid} onChange={(e) => setSsid(e.target.value)} />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t("Security", "الأمان")}>
              <Select value={security} onValueChange={setSecurity}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {["WPA2", "WPA3", "WEP", "Open"].map((s) => (
                    <SelectItem key={s} value={s}>
                      {s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field
              label={t("Password", "كلمة المرور")}
              hint={t("At least 8 characters.", "8 أحرف على الأقل.")}
            >
              <Input dir="ltr" value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
          </div>
          <Button
            size="sm"
            disabled={save.isPending}
            onClick={() => {
              if (!ssid.trim() || (security !== "Open" && password.length < 8)) {
                setErr(
                  t(
                    "Enter a network name and an 8+ character password.",
                    "أدخل اسم الشبكة وكلمة مرور من 8 أحرف على الأقل.",
                  ),
                );
                return;
              }
              setErr("");
              save.mutate(undefined);
            }}
          >
            {t("Save network", "حفظ الشبكة")}
          </Button>
        </div>
      </div>
    </div>
  );
}

function PackageDialog({
  edit,
  onClose,
}: {
  edit: { p: Partial<WifiPackage>; isNew: boolean } | null;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const [p, setP] = useState<Partial<WifiPackage> | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    if (edit) {
      setP(edit.p);
      setErr("");
    }
  }, [edit]);
  const save = useTMutation(
    async () => {
      const body = {
        name: p!.name?.trim(),
        durationMinutes: n(p!.durationMinutes),
        speedMbps: p!.speedMbps == null || p!.speedMbps === "" ? null : Number(p!.speedMbps),
        dataMode: p!.dataMode || null,
        quotaMb: p!.quotaMb == null || p!.quotaMb === "" ? null : Number(p!.quotaMb),
        price: n(p!.price),
        sortOrder: n(p!.sortOrder),
      };
      if (edit?.isNew) return tpost("/wifi/packages", body);
      const detail = await tapi<WifiPackage>(`/wifi/packages/${p!.id}`);
      return tput(`/wifi/packages/${p!.id}`, {
        ...body,
        concurrencyToken: detail.concurrencyToken,
      });
    },
    { invalidate: invalidateWifi, success: t("Package saved", "تم حفظ الباقة") },
  );
  return (
    <Dialog open={!!edit} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="rounded-2xl">
        <DialogHeader className="text-start">
          <DialogTitle>
            {edit?.isNew
              ? t("Add WiFi package", "إضافة باقة واي فاي")
              : t("Edit package", "تعديل الباقة")}
          </DialogTitle>
        </DialogHeader>
        {p && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("Name", "الاسم")} required error={err} className="sm:col-span-2">
              <Input value={p.name ?? ""} onChange={(e) => setP({ ...p, name: e.target.value })} />
            </Field>
            <Field label={t("Duration (minutes)", "المدة (دقائق)")}>
              <Input
                type="number"
                min={1}
                value={n(p.durationMinutes)}
                onChange={(e) => setP({ ...p, durationMinutes: Number(e.target.value) })}
              />
            </Field>
            <Field label={t("Price (EGP)", "السعر (ج.م)")}>
              <Input
                type="number"
                min={0}
                value={n(p.price)}
                onChange={(e) => setP({ ...p, price: Number(e.target.value) })}
              />
            </Field>
            <Field label={t("Speed (Mbps, optional)", "السرعة (Mbps، اختياري)")}>
              <Input
                type="number"
                min={0}
                value={p.speedMbps ?? ""}
                onChange={(e) => setP({ ...p, speedMbps: e.target.value })}
              />
            </Field>
            <Field label={t("Quota (MB, optional)", "الحصة (MB، اختياري)")}>
              <Input
                type="number"
                min={0}
                value={p.quotaMb ?? ""}
                onChange={(e) => setP({ ...p, quotaMb: e.target.value })}
              />
            </Field>
            <Field label={t("Data mode", "وضع البيانات")}>
              <Input
                value={p.dataMode ?? ""}
                onChange={(e) => setP({ ...p, dataMode: e.target.value })}
                placeholder="Unlimited / Quota"
              />
            </Field>
            <Field label={t("Sort order", "ترتيب العرض")}>
              <Input
                type="number"
                value={n(p.sortOrder)}
                onChange={(e) => setP({ ...p, sortOrder: Number(e.target.value) })}
              />
            </Field>
          </div>
        )}
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose}>
            {t("Cancel", "إلغاء")}
          </Button>
          <Button
            disabled={save.isPending}
            onClick={() => {
              if (!p?.name?.trim() || !(n(p.price) >= 0) || n(p.durationMinutes) < 15) {
                setErr(
                  t(
                    "A name, a price and at least 15 minutes are required.",
                    "الاسم والسعر و15 دقيقة على الأقل مطلوبة.",
                  ),
                );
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

function VouchersDialog({ pkg, onClose }: { pkg: WifiPackage | null; onClose: () => void }) {
  const { t, num } = useI18n();
  const [codes, setCodes] = useState("");
  const [voidCode, setVoidCode] = useState("");
  const summaryQ = useTQuery<{ available: Num; assigned: Num; void: Num; total: Num }>(
    ["owner", "wifi-voucher-summary", pkg?.id],
    tget(`/wifi/packages/${pkg?.id}/vouchers/summary`),
    { enabled: !!pkg },
  );
  const importCodes = useTMutation(
    () =>
      tpost<{ added: Num; duplicate: Num; invalid: Num }>(
        `/wifi/packages/${pkg!.id}/vouchers/import`,
        {
          codes: codes
            .split(/[\s,]+/)
            .map((c) => c.trim())
            .filter(Boolean),
        },
      ),
    { invalidate: invalidateWifi },
  );
  const voidVoucher = useTMutation(
    () => tpost(`/wifi/packages/${pkg!.id}/vouchers/void`, { code: voidCode.trim() }),
    { invalidate: invalidateWifi, success: t("Voucher voided", "تم إلغاء القسيمة") },
  );
  const s = summaryQ.data;
  return (
    <Dialog open={!!pkg} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="rounded-2xl">
        <DialogHeader className="text-start">
          <DialogTitle>
            {pkg?.name} · {t("Vouchers", "القسائم")}
          </DialogTitle>
          <DialogDescription>
            {t(
              "Import voucher codes from your router/provider, or void a code.",
              "استورد أكواد القسائم من الراوتر/المزود، أو ألغِ كودًا.",
            )}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid grid-cols-4 gap-2 text-center text-sm">
            {(
              [
                [t("Available", "متاحة"), s?.available],
                [t("Assigned", "مُسندة"), s?.assigned],
                [t("Void", "ملغاة"), s?.void],
                [t("Total", "الإجمالي"), s?.total],
              ] as const
            ).map(([label, v]) => (
              <div key={label} className="rounded-xl bg-muted p-3">
                <p className="num font-bold">{num(n(v))}</p>
                <p className="text-[11px] text-muted-foreground">{label}</p>
              </div>
            ))}
          </div>
          <Field label={t("Import codes (one per line)", "استيراد أكواد (كود في كل سطر)")}>
            <Textarea
              dir="ltr"
              rows={4}
              value={codes}
              onChange={(e) => setCodes(e.target.value)}
              placeholder={"CODE-001\nCODE-002"}
            />
          </Field>
          <Button
            disabled={!codes.trim() || importCodes.isPending}
            onClick={() =>
              importCodes.mutate(undefined, {
                onSuccess: (r) => {
                  toast.success(
                    t(
                      `${n(r.added)} added · ${n(r.duplicate)} duplicate · ${n(r.invalid)} invalid`,
                      `أُضيف ${n(r.added)} · مكرر ${n(r.duplicate)} · غير صالح ${n(r.invalid)}`,
                    ),
                  );
                  setCodes("");
                },
              })
            }
          >
            {t("Import vouchers", "استيراد القسائم")}
          </Button>
          <div className="flex gap-2">
            <Input
              dir="ltr"
              value={voidCode}
              onChange={(e) => setVoidCode(e.target.value)}
              placeholder={t("Code to void", "الكود المراد إلغاؤه")}
            />
            <Button
              variant="outline"
              className="text-destructive"
              disabled={!voidCode.trim() || voidVoucher.isPending}
              onClick={() => voidVoucher.mutate(undefined, { onSuccess: () => setVoidCode("") })}
            >
              {t("Void", "إلغاء")}
            </Button>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t("Close", "إغلاق")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
