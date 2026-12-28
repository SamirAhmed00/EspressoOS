import { useMemo, useState, useSyncExternalStore } from "react";
import { usePersistentState } from "@/components/app/usePersistentState";
import { getSession } from "@/lib/api/client";
import { listAll, tget, useTQuery, type Branch, type CafeProfile } from "./api";

export { usePersistentState };

export type RangeKey = "today" | "7d" | "30d" | "custom";
export interface CustomRange {
  from: number;
  to: number;
}
export interface Range {
  from: number;
  to: number;
}

export const DAY = 86_400_000;
export const startOfDay = (ms: number) => {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};
export const ymd = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
/** API end date is exclusive: a one-day range must send the next day or the backend 400s. */
export const apiEndYmd = (r: Range) => ymd(startOfDay(r.to) + DAY);
export function rangeFor(key: Exclude<RangeKey, "custom">): Range {
  const today = startOfDay(Date.now());
  const days = key === "today" ? 1 : key === "7d" ? 7 : 30;
  return { from: today - (days - 1) * DAY, to: Date.now() };
}
export const previousRange = (r: Range): Range => {
  const len = startOfDay(r.to) - startOfDay(r.from) + DAY;
  return { from: r.from - len, to: r.from - 1 };
};

// Branch filter: device-local UI preference shared by header + pages.
const FILTER_KEY = "cafehub_ui:owner-branch";
const listeners = new Set<() => void>();
let filterCache: string | null = null;
function readFilter(): string {
  if (filterCache == null) {
    try {
      filterCache = localStorage.getItem(FILTER_KEY) ?? "all";
    } catch {
      filterCache = "all";
    }
  }
  return filterCache;
}
export function setOwnerBranchFilter(v: string) {
  filterCache = v;
  try {
    localStorage.setItem(FILTER_KEY, v);
  } catch {
    /* ignore */
  }
  listeners.forEach((l) => l());
}
export function useOwnerBranchFilter(): string {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    readFilter,
    () => "all",
  );
}

/** Owner portal scope: real branches + café profile + header branch filter. */
export function useOwnerScope() {
  const slug = getSession()?.slug ?? "";
  const branchesQ = useTQuery<Branch[]>(["owner", "branches"], () => listAll<Branch>("/branches"), {
    staleTime: 5 * 60_000,
  });
  const profileQ = useTQuery<CafeProfile>(["owner", "cafe-profile"], tget("/cafe-profile"), {
    staleTime: 5 * 60_000,
  });
  const filter = useOwnerBranchFilter();
  const branches = useMemo(() => branchesQ.data ?? [], [branchesQ.data]);
  const branchId = filter !== "all" && branches.some((b) => b.id === filter) ? filter : undefined;
  return {
    slug,
    branches,
    branchId,
    /** Branch ids in scope (selected branch, or all) for BranchId-required endpoints. */
    scopeBranchIds: branchId ? [branchId] : branches.map((b) => b.id),
    cafeName: profileQ.data?.cafeName ?? slug,
    profile: profileQ.data,
    isLoading: branchesQ.isLoading || profileQ.isLoading,
    error: branchesQ.error ?? profileQ.error,
    refetch: () => {
      void branchesQ.refetch();
      void profileQ.refetch();
    },
  };
}

/** Date-range filter. Pass `persistKey` to remember the choice between visits. */
export function useRange(initial: RangeKey = "7d", persistKey?: string) {
  const [state, setState] = usePersistentState<{ key: RangeKey; custom?: CustomRange }>(
    persistKey,
    { key: initial },
  );
  const [tick, setTick] = useState(0);
  const key = state.key === "custom" && !state.custom ? initial : state.key;
  const range: Range = useMemo(() => {
    if (key === "custom" && state.custom) {
      const to = Math.min(Date.now(), startOfDay(state.custom.to) + DAY - 1);
      return { from: startOfDay(state.custom.from), to };
    }
    return rangeFor(key === "custom" ? "7d" : key);
    // `tick` lets "Refresh" move the window end to now
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, state.custom, tick]);
  return {
    key,
    range,
    custom: state.custom,
    setKey: (k: RangeKey) => setState((s) => ({ ...s, key: k })),
    setCustom: (c: CustomRange) => setState({ key: "custom", custom: c }),
    refresh: () => setTick((x) => x + 1),
  };
}
