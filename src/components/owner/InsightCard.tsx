import { Lightbulb } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { n, type InsightsResponse } from "./api";

export type Insight = InsightsResponse["cards"][number];

/** Backend insight card: title, evidence (key/value), recommendation, confidence. */
export function InsightCard({
  insight,
  compact,
  delay = 0,
}: {
  insight: Insight;
  compact?: boolean;
  delay?: number;
}) {
  const { t, pct, num } = useI18n();
  const confidence = Math.min(
    1,
    Math.max(0, n(insight.confidence) > 1 ? n(insight.confidence) / 100 : n(insight.confidence)),
  );
  const evidence = compact ? insight.evidence.slice(0, 1) : insight.evidence;
  return (
    <article
      className="hover-lift row-in surface-card flex flex-col p-5"
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-info-soft text-info">
          <Lightbulb className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="font-bold leading-snug">{insight.title}</h3>
        </div>
      </div>
      {evidence.length > 0 && (
        <dl className="mt-4 grid gap-2 rounded-xl bg-tint p-3 text-sm sm:grid-cols-2">
          {evidence.map((e, i) => (
            <div key={i} className="flex items-center justify-between gap-2">
              <dt className="truncate text-xs text-muted-foreground">{e.key}</dt>
              <dd className="num shrink-0 font-semibold" dir="auto">
                {num(n(e.value), 2)}
              </dd>
            </div>
          ))}
        </dl>
      )}
      <p className="mt-4 text-sm">
        <span className="font-semibold">{t("Suggested action: ", "الإجراء المقترح: ")}</span>
        <span className="text-muted-foreground">{insight.recommendation}</span>
      </p>
      <div className="mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-2 pt-4">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span>{t("Evidence strength", "قوة الدليل")}</span>
          <span className="h-1.5 w-16 overflow-hidden rounded-full bg-muted">
            <span
              className="block h-full rounded-full bg-secondary"
              style={{ width: `${confidence * 100}%` }}
            />
          </span>
          <span className="num">{pct(Math.round(confidence * 100))}</span>
        </div>
      </div>
    </article>
  );
}
