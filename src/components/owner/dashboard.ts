import { useQueries } from "@tanstack/react-query";
import { tapi } from "@/lib/api/client";
import { n, qs, useTQuery, type DashboardResponse } from "./api";
import { apiEndYmd, DAY, previousRange, startOfDay, ymd, type Range } from "./scope";

export const fetchDashboard = (range: Range, branchId?: string) =>
  tapi<DashboardResponse>(
    `/dashboard${qs({ from: ymd(range.from), to: apiEndYmd(range), branchId })}`,
  );

export function useDashboard(range: Range, branchId?: string) {
  return useTQuery<DashboardResponse>(
    ["owner", "dashboard", ymd(range.from), ymd(range.to), branchId ?? "all"],
    () => fetchDashboard(range, branchId),
    { staleTime: 60_000 },
  );
}
export function usePreviousDashboard(range: Range, branchId?: string) {
  const prev = previousRange(range);
  return useTQuery<DashboardResponse>(
    ["owner", "dashboard", ymd(prev.from), ymd(prev.to), branchId ?? "all"],
    () => fetchDashboard(prev, branchId),
    { staleTime: 60_000 },
  );
}

export interface TrendPoint {
  [key: string]: number;
  t: number;
  sales: number;
  orders: number;
  collected: number;
}

/**
 * No time-series endpoint exists, so the trend is built from one /dashboard
 * call per bucket (daily up to 14 days, otherwise ~weekly buckets).
 */
export function useDashboardTrend(
  range: Range,
  branchId?: string,
  enabled = true,
): { points: TrendPoint[]; isLoading: boolean } {
  const days = Math.max(1, Math.round((startOfDay(range.to) - startOfDay(range.from)) / DAY) + 1);
  const bucketDays = days <= 14 ? 1 : Math.ceil(days / 10);
  const buckets: Range[] = [];
  for (let d = 0; d < days; d += bucketDays) {
    const from = startOfDay(range.from) + d * DAY;
    buckets.push({ from, to: Math.min(from + bucketDays * DAY - 1, range.to) });
  }
  const queries = useQueries({
    queries: buckets.map((b) => ({
      queryKey: ["owner", "dashboard", ymd(b.from), ymd(b.to), branchId ?? "all"],
      queryFn: () => fetchDashboard(b, branchId),
      enabled,
      staleTime: 5 * 60_000,
      gcTime: 10 * 60_000,
      refetchOnWindowFocus: false,
    })),
  });
  return {
    isLoading: queries.some((q) => q.isLoading),
    points: buckets.map((b, i) => ({
      t: b.from,
      sales: n(queries[i]?.data?.metrics.sales),
      orders: n(queries[i]?.data?.metrics.orders),
      collected: n(queries[i]?.data?.metrics.collected),
    })),
  };
}

export function useBranchDashboards(range: Range, branchIds: string[], enabled = true) {
  const queries = useQueries({
    queries: branchIds.map((id) => ({
      queryKey: ["owner", "dashboard", ymd(range.from), ymd(range.to), id],
      queryFn: () => fetchDashboard(range, id),
      enabled,
      staleTime: 5 * 60_000,
      gcTime: 10 * 60_000,
      refetchOnWindowFocus: false,
    })),
  });
  return {
    isLoading: queries.some((q) => q.isLoading),
    byBranch: new Map(branchIds.map((id, i) => [id, queries[i]?.data] as const)),
  };
}

export const deltaOf = (cur: number, prev: number): { value: string; up: boolean } | null => {
  if (!prev) return null;
  const pct = ((cur - prev) / Math.abs(prev)) * 100;
  return { value: `${pct >= 0 ? "+" : ""}${Math.round(pct * 10) / 10}%`, up: pct >= 0 };
};
