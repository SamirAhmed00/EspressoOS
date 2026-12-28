import type { ReactNode } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";

/** Shared loading / error shell for owner pages (same card language). */
export function QueryState({
  isLoading,
  error,
  refetch,
  children,
  rows = 3,
}: {
  isLoading: boolean;
  error?: Error | null;
  refetch?: () => void;
  children: ReactNode;
  rows?: number;
}) {
  const { t } = useI18n();
  if (isLoading) {
    return (
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" aria-busy="true">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="skeleton-shimmer h-40 rounded-2xl" />
        ))}
      </div>
    );
  }
  if (error) {
    return (
      <div className="surface-card flex flex-col items-center gap-3 p-8 text-center" role="alert">
        <span className="grid size-12 place-items-center rounded-2xl bg-danger-soft text-danger">
          <AlertTriangle className="size-5" />
        </span>
        <p className="font-bold">{t("Couldn't load this data", "تعذر تحميل البيانات")}</p>
        <p className="max-w-md text-sm text-muted-foreground">{error.message}</p>
        {refetch && (
          <Button variant="outline" onClick={refetch}>
            <RefreshCw />
            {t("Try again", "حاول مرة أخرى")}
          </Button>
        )}
      </div>
    );
  }
  return <>{children}</>;
}
