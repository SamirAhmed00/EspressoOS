import { createFileRoute } from "@tanstack/react-router";
import { RefreshCw, Sparkles } from "lucide-react";
import { PageHeader } from "@/components/app/PageHeader";
import { EmptyState } from "@/components/app/EmptyState";
import { InsightCard } from "@/components/owner/InsightCard";
import { QueryState } from "@/components/owner/QueryState";
import { useOwnerScope, useRange, ymd, apiEndYmd } from "@/components/owner/scope";
import { RangeTabs } from "@/components/owner/RangeTabs";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { qs, tget, useTQuery, type InsightsResponse } from "@/components/owner/api";

export const Route = createFileRoute("/owner/insights")({ component: InsightsPage });

function InsightsPage() {
  const { t, dateTime } = useI18n();
  const { branchId } = useOwnerScope();
  const { key, range, setKey } = useRange("30d", "owner-insights-range");
  const q = useTQuery<InsightsResponse>(
    ["owner", "insights", ymd(range.from), ymd(range.to), branchId ?? "all"],
    tget(`/insights${qs({ from: ymd(range.from), to: apiEndYmd(range), branchId })}`),
  );
  const cards = q.data?.cards ?? [];
  return (
    <>
      <PageHeader
        eyebrow={
          <span className="inline-flex items-center gap-1.5">
            <Sparkles className="size-4" />
            {t("Business insights", "رؤى الأعمال")}
          </span>
        }
        title={t("What your data is telling you", "ماذا تقول بياناتك")}
        description={t(
          "Each card shows the evidence and a suggested action, computed from your café's own orders, payments and stock.",
          "كل بطاقة توضح الدليل والإجراء المقترح، محسوبة من طلبات ومدفوعات ومخزون مقهاك.",
        )}
        actions={
          <>
            <RangeTabs value={key} onChange={setKey} />
            <Button variant="outline" onClick={() => void q.refetch()} disabled={q.isFetching}>
              <RefreshCw className={q.isFetching ? "animate-spin" : ""} />
              {t("Refresh", "تحديث")}
            </Button>
          </>
        }
      />
      {q.data && (
        <p className="mb-4 text-xs text-muted-foreground">
          {t("Last analysed", "آخر تحليل")} {dateTime(q.data.generatedAt)}
          {q.data.source && <> · {q.data.source}</>}
        </p>
      )}
      <QueryState isLoading={q.isLoading} error={q.error} refetch={() => void q.refetch()} rows={6}>
        {cards.length === 0 ? (
          <EmptyState
            icon={Sparkles}
            title={t("Not enough data yet", "لا توجد بيانات كافية بعد")}
            description={
              q.data?.reason ??
              t(
                "Insights appear after a few days of orders.",
                "تظهر الرؤى بعد أيام قليلة من الطلبات.",
              )
            }
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {cards.map((c, k) => (
              <InsightCard key={k} insight={c} delay={k * 70} />
            ))}
          </div>
        )}
      </QueryState>
    </>
  );
}
