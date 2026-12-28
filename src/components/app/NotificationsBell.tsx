import { Bell } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { api, getSession } from "@/lib/api/client";
import { cn } from "@/lib/utils";

interface AdminNotification { id: string; kind: string; state: string; createdAt: string; sentAt?: string | null; lastErrorCode?: string | null; }

export function NotificationsBell({ audience }: { audience: "super_admin" | "owner" | "staff"; scopeId?: string }) {
  const { t, relative } = useI18n();
  const isAdmin = audience === "super_admin" && getSession()?.kind === "admin";
  const q = useQuery({
    queryKey: ["admin-notifications"],
    enabled: isAdmin,
    refetchInterval: 30000,
    queryFn: async () => {
      const r = await api<{ items?: AdminNotification[] }>("/api/v1/admin/notifications?Page=1&PageSize=12");
      return r.items ?? [];
    },
  });
  const list = isAdmin ? (q.data ?? []) : [];
  const unread = list.filter((n) => n.state === "Pending" || n.state === "Failed").length;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={t(`Notifications (${unread} unread)`, `الإشعارات (${unread} غير مقروء)`)}>
          <Bell className={cn(unread > 0 && "ring-alert")} key={unread} />
          {unread > 0 && <span className="num absolute end-1.5 top-1.5 grid min-w-4 place-items-center rounded-full bg-secondary px-1 text-[10px] font-bold text-secondary-foreground">{unread}</span>}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(92vw,360px)] rounded-2xl p-0">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <p className="text-sm font-bold">{t("Notifications", "الإشعارات")}</p>
        </div>
        <ul className="max-h-[60vh] overflow-y-auto">
          {list.length === 0 && <li className="px-4 py-8 text-center text-sm text-muted-foreground">{isAdmin ? t("You're all caught up.", "لا توجد إشعارات جديدة.") : t("Notifications are not available yet.", "الإشعارات غير متاحة بعد.")}</li>}
          {list.map((n) => (
            <li key={n.id} className="border-b last:border-0">
              <div className="flex gap-3 px-4 py-3">
                <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", n.state === "Sent" ? "bg-border" : "bg-secondary")} />
                <div className="min-w-0">
                  <p className="text-sm font-semibold" dir="ltr">{n.kind}</p>
                  <p className="text-xs text-muted-foreground">{n.state}{n.lastErrorCode ? ` · ${n.lastErrorCode}` : ""}</p>
                  <p className="mt-1 text-[11px] text-muted-foreground">{relative(n.createdAt)}</p>
                </div>
              </div>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
