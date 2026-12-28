import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, Inbox, Loader2 } from "lucide-react";
import { PageHeader } from "@/components/app/PageHeader";
import { StatusBadge } from "@/components/app/StatusBadge";
import { SearchInput } from "@/components/app/SearchInput";
import { EmptyState } from "@/components/app/EmptyState";
import { Pager, usePaged } from "@/components/app/Pager";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useI18n } from "@/lib/i18n";
import { api } from "@/lib/api/client";
import {
  paymentBadge, shortId, stateBadge,
  type OffsetPage, type OnboardingRequestListItem,
} from "@/components/onboarding/shared";

export const Route = createFileRoute("/admin/requests/")({ component: Requests });

// Tab key -> backend OnboardingRequestStatus values.
const TAB_STATES: Record<string, string[] | null> = {
  awaiting_review: ["PaidAwaitingReview"],
  approved: ["Approved"],
  rejected: ["Rejected"],
  awaiting_payment: ["AwaitingPayment", "PaymentFailed"],
  all: null,
};

function Requests() {
  const { t, dateTime } = useI18n();
  const [tab, setTab] = useState("awaiting_review");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const query = useQuery({
    queryKey: ["admin-onboarding-requests", "list"],
    // First 100 requests; tab counts/search filter client-side like before.
    // Server-side State filter exists but counts would need one call per tab
    // (pagination beyond 100: gap Q-A4).
    queryFn: () => api<OffsetPage<OnboardingRequestListItem>>(
      "/api/v1/admin/onboarding-requests?Page=1&PageSize=100&IncludeTotalCount=true",
    ),
    retry: false,
  });
  const all = useMemo(() => query.data?.items ?? [], [query.data]);
  const list = useMemo(
    () => all
      .filter((r) => { const states = TAB_STATES[tab]; return !states || states.includes(r.state); })
      .filter((r) => !q || `${r.cafeName} ${r.ownerFullName} ${r.ownerEmail} ${r.tenantSlug}`.toLowerCase().includes(q.toLowerCase()))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [all, tab, q],
  );
  const { rows, pages, page: p } = usePaged(list, page, 8);
  const count = (k: string) => { const states = TAB_STATES[k]; return all.filter((r) => !states || states.includes(r.state)).length; };
  const tabs = [["awaiting_review", t("Awaiting review", "بانتظار المراجعة")], ["approved", t("Approved", "معتمد")], ["rejected", t("Rejected", "مرفوض")], ["awaiting_payment", t("Unpaid", "غير مدفوع")], ["all", t("All", "الكل")]] as const;
  return (
    <>
      <PageHeader title={t("Onboarding requests", "طلبات الانضمام")} description={t("Paid registrations must be reviewed before any tenant is created.", "يجب مراجعة التسجيلات المدفوعة قبل إنشاء أي مستأجر.")} />
      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <Tabs value={tab} onValueChange={(v) => { setTab(v); setPage(1); }}>
          <TabsList className="h-auto flex-wrap rounded-xl bg-muted p-1">
            {tabs.map(([k, l]) => <TabsTrigger key={k} value={k} className="rounded-lg data-[state=active]:shadow-card">{l} <span className="num ms-1.5 text-xs text-muted-foreground">{count(k)}</span></TabsTrigger>)}
          </TabsList>
        </Tabs>
        <SearchInput value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder={t("Search café, owner, slug…", "ابحث بالمقهى أو المالك أو المعرّف…")} />
      </div>
      {query.isPending ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />{t("Loading requests…", "جارٍ تحميل الطلبات…")}</p>
      ) : query.isError ? (
        <EmptyState icon={AlertTriangle} title={t("Couldn't load requests", "تعذر تحميل الطلبات")}
          description={query.error instanceof Error ? query.error.message : t("Please try again.", "حاول مجددًا.")}
          action={<Button onClick={() => void query.refetch()}>{t("Try again", "حاول مجددًا")}</Button>} />
      ) : rows.length === 0 ? (
        <EmptyState icon={Inbox} title={t("No requests here", "لا توجد طلبات")} description={t("Try another tab or clear the search.", "جرّب تبويبًا آخر أو امسح البحث.")} />
      ) : (
        <div className="surface-card overflow-hidden">
          <Table className="hidden md:table">
            <TableHeader><TableRow><TableHead>{t("Café", "المقهى")}</TableHead><TableHead>{t("Plan version", "نسخة الباقة")}</TableHead><TableHead>{t("Payment", "الدفع")}</TableHead><TableHead>{t("Review", "المراجعة")}</TableHead><TableHead>{t("Provisioning", "التجهيز")}</TableHead><TableHead>{t("Submitted", "التقديم")}</TableHead></TableRow></TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.requestId} className="row-in cursor-pointer">
                  <TableCell><Link to="/admin/requests/$id" params={{ id: r.requestId }} className="font-semibold hover:text-secondary">{r.cafeName}</Link><p className="text-xs text-muted-foreground">{r.ownerFullName} · {r.tenantSlug}</p></TableCell>
                  <TableCell><span className="font-mono text-xs" dir="ltr">{shortId(r.planVersionId)}</span></TableCell>
                  <TableCell><StatusBadge status={paymentBadge(r.state)} /></TableCell>
                  <TableCell><StatusBadge status={stateBadge(r.state)} /></TableCell>
                  <TableCell>{r.state === "Approved"
                    ? <StatusBadge status="running" label={t("Approved", "معتمد")} />
                    : <span className="text-xs text-muted-foreground">—</span>}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">{dateTime(r.createdAt)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <ul className="divide-y md:hidden">
            {rows.map((r) => (
              <li key={r.requestId}><Link to="/admin/requests/$id" params={{ id: r.requestId }} className="block p-4 hover:bg-muted">
                <div className="flex items-center justify-between gap-2"><p className="font-semibold">{r.cafeName}</p><StatusBadge status={stateBadge(r.state)} /></div>
                <p className="mt-1 text-xs text-muted-foreground">{r.ownerFullName} · {r.tenantSlug} · {dateTime(r.createdAt)}</p>
              </Link></li>
            ))}
          </ul>
        </div>
      )}
      <Pager page={p} pages={pages} total={list.length} onPage={setPage} />
    </>
  );
}
