import { useMemo, useState } from "react";
import { ClipboardList } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SearchInput } from "@/components/app/SearchInput";
import { StatusBadge } from "@/components/app/StatusBadge";
import { EmptyState } from "@/components/app/EmptyState";
import { Pager, usePaged } from "@/components/app/Pager";
import { QueryState } from "@/components/owner/QueryState";
import { useI18n } from "@/lib/i18n";
import {
  isPendingOrder,
  listAll,
  listByBranches,
  n,
  statusKey,
  statusLabel,
  useTQuery,
  type Branch,
  type OrderItem,
} from "@/components/owner/api";
import { DAY, startOfDay } from "@/components/owner/scope";
import { OrderDetailSheet } from "./OrderDetail";
import { cn } from "@/lib/utils";

/**
 * Live order feed. GET /orders requires BranchId, so all-branches fans out per branch.
 * Realtime is still in progress on the backend — this polls every 10s meanwhile.
 * `cafeId` is accepted for backward compatibility and ignored (tenant comes from the slug).
 */
export function OrderFeed({
  branchId,
  canOperate = true,
  defaultDate = "today",
  showBranch = true,
  initialOpen,
}: {
  cafeId?: string;
  branchId?: string;
  canOperate?: boolean;
  defaultDate?: "today" | "7d" | "all";
  showBranch?: boolean;
  initialOpen?: string;
}) {
  const { t, money, relative } = useI18n();
  const branchesQ = useTQuery<Branch[]>(["owner", "branches"], () => listAll<Branch>("/branches"), {
    staleTime: 5 * 60_000,
  });
  const branchIds = branchId ? [branchId] : (branchesQ.data ?? []).map((b) => b.id);
  const ordersQ = useTQuery<OrderItem[]>(
    ["owner", "orders", branchId ?? "all"],
    () => listByBranches<OrderItem>("/orders", branchIds),
    { enabled: branchIds.length > 0, refetchInterval: 30_000 },
  );
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("all");
  const [source, setSource] = useState("all");
  const [when, setWhen] = useState(defaultDate);
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<string | null>(initialOpen ?? null);
  const branchName = (id: string) => branchesQ.data?.find((b) => b.id === id)?.name ?? "";
  const statuses = useMemo(
    () => [...new Set((ordersQ.data ?? []).map((o) => o.status))],
    [ordersQ.data],
  );
  const sources = useMemo(
    () => [...new Set((ordersQ.data ?? []).map((o) => o.serviceType).filter(Boolean))],
    [ordersQ.data],
  );
  const list = useMemo(() => {
    const from =
      when === "today"
        ? startOfDay(Date.now())
        : when === "7d"
          ? startOfDay(Date.now()) - 6 * DAY
          : 0;
    return (ordersQ.data ?? [])
      .filter((o) => new Date(o.submittedAt).getTime() >= from)
      .filter(
        (o) =>
          status === "all" ||
          (status === "active"
            ? !["rejected", "served", "completed", "cancelled"].includes(statusKey(o.status))
            : o.status === status),
      )
      .filter((o) => source === "all" || o.serviceType === source)
      .filter(
        (o) =>
          !q ||
          `${n(o.orderNumber)} ${o.tableNumber ?? ""} ${o.guestDisplayName}`
            .toLowerCase()
            .includes(q.toLowerCase()),
      )
      .sort(
        (a, b) =>
          Number(isPendingOrder(b.status)) - Number(isPendingOrder(a.status)) ||
          b.submittedAt.localeCompare(a.submittedAt),
      );
  }, [ordersQ.data, q, status, source, when]);
  const { rows, pages, page: p } = usePaged(list, page, 12);
  const reset = () => setPage(1);
  const openOrder =
    list.find((o) => o.id === open) ?? (ordersQ.data ?? []).find((o) => o.id === open);

  return (
    <>
      <div className="mb-4 flex flex-col gap-2 lg:flex-row lg:flex-wrap lg:items-center">
        <SearchInput
          value={q}
          onChange={(v) => {
            setQ(v);
            reset();
          }}
          placeholder={t("Order #, table or name…", "رقم الطلب أو الطاولة أو الاسم…")}
          className="lg:w-64"
        />
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:flex">
          <Select
            value={when}
            onValueChange={(v) => {
              setWhen(v as typeof when);
              reset();
            }}
          >
            <SelectTrigger className="lg:w-32">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="today">{t("Today", "اليوم")}</SelectItem>
              <SelectItem value="7d">{t("7 days", "7 أيام")}</SelectItem>
              <SelectItem value="all">{t("All time", "الكل")}</SelectItem>
            </SelectContent>
          </Select>
          <Select
            value={status}
            onValueChange={(v) => {
              setStatus(v);
              reset();
            }}
          >
            <SelectTrigger className="lg:w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("All states", "كل الحالات")}</SelectItem>
              <SelectItem value="active">{t("Active", "نشطة")}</SelectItem>
              {statuses.map((s) => (
                <SelectItem key={s} value={s}>
                  <StatusBadge status={statusKey(s)} label={statusLabel(s, t)} />
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={source}
            onValueChange={(v) => {
              setSource(v);
              reset();
            }}
          >
            <SelectTrigger className="lg:w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("Any source", "أي مصدر")}</SelectItem>
              {sources.map((s) => (
                <SelectItem key={s} value={s}>
                  {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <QueryState
        isLoading={branchesQ.isLoading || ordersQ.isLoading}
        error={ordersQ.error}
        refetch={() => void ordersQ.refetch()}
      >
        {rows.length === 0 ? (
          <EmptyState
            icon={ClipboardList}
            title={t("No orders match", "لا توجد طلبات مطابقة")}
            description={t(
              "Adjust the filters or wait for new orders.",
              "عدّل عوامل التصفية أو انتظر طلبات جديدة.",
            )}
          />
        ) : (
          <ul className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
            {rows.map((o, i) => (
              <li key={o.id} className="row-in" style={{ animationDelay: `${i * 30}ms` }}>
                <button
                  onClick={() => setOpen(o.id)}
                  className={cn(
                    "hover-lift surface-card w-full p-4 text-start",
                    isPendingOrder(o.status) && "border-warning/60 ring-2 ring-warning/20",
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-bold">
                        #{n(o.orderNumber)}
                        {o.tableNumber != null && (
                          <>
                            {" "}
                            · {t("Table", "طاولة")} {n(o.tableNumber)}
                          </>
                        )}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {showBranch && branchName(o.branchId) && <>{branchName(o.branchId)} · </>}
                        {relative(o.submittedAt)}
                        {o.guestDisplayName && <> · {o.guestDisplayName}</>}
                      </p>
                    </div>
                    <StatusBadge status={statusKey(o.status)} label={statusLabel(o.status, t)} />
                  </div>
                  <p className="mt-3 line-clamp-1 text-sm text-muted-foreground">
                    {o.items.map((i) => `${n(i.quantity)}× ${i.productName}`).join(", ")}
                  </p>
                  <div className="mt-3 flex items-center gap-2">
                    <StatusBadge status={statusKey(o.serviceType)} label={o.serviceType} />
                    <span className="ms-auto text-end">
                      <span className="num block font-bold">{money(n(o.totalAmount))}</span>
                    </span>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </QueryState>
      <Pager page={p} pages={pages} total={list.length} onPage={setPage} />
      <OrderDetailSheet
        orderId={open}
        branchId={openOrder?.branchId ?? branchId}
        onOpenChange={(v) => !v && setOpen(null)}
        canOperate={canOperate}
      />
    </>
  );
}
