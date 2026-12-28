import { Store } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useI18n } from "@/lib/i18n";
import { setOwnerBranchFilter, useOwnerBranchFilter, useOwnerScope } from "./scope";

export function BranchFilter({ className }: { className?: string }) {
  const { t } = useI18n();
  const value = useOwnerBranchFilter();
  const { branches } = useOwnerScope();
  return (
    <Select
      value={branches.some((b) => b.id === value) ? value : "all"}
      onValueChange={setOwnerBranchFilter}
    >
      <SelectTrigger
        className={className ?? "h-10 w-auto min-w-36 gap-2 sm:min-w-44"}
        aria-label={t("Branch filter", "تصفية الفرع")}
      >
        <Store className="size-4 text-secondary" />
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">{t("All branches", "كل الفروع")}</SelectItem>
        {branches.map((b) => (
          <SelectItem key={b.id} value={b.id}>
            {b.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
