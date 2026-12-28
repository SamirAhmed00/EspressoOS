import { useEffect, type ReactNode } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { getSession, sessionHome } from "@/lib/api/client";
export type Role = "super_admin" | "owner" | "captain" | "barista" | "guest";
const META: Record<string, { en: string; ar: string }> = {
  super_admin: { en: "EspressoOS Admin", ar: "مدير منصة EspressoOS" },
  owner: { en: "Café Owner", ar: "صاحب المقهى" },
  captain: { en: "Captain / Staff", ar: "كابتن / موظف" },
  barista: { en: "Barista / Kitchen", ar: "باريستا / مطبخ" },
  guest: { en: "Guest", ar: "زائر" },
};
export function RoleGate({ allow, children }: { allow: Role[]; children: ReactNode }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const session = typeof window !== "undefined" ? getSession() : null;
  const home = sessionHome(session);
  const allowed = !!session && (allow.includes("super_admin") ? session.kind === "admin" : allow.includes("owner") ? home === "/owner" : session.kind === "tenant");
  useEffect(() => { if (!session) navigate({ to: allow.includes("super_admin") ? "/admin/login" : "/login" }); }, [session, navigate, allow]);
  if (!session) return null;
  if (allowed) return <>{children}</>;
  const m = META[allow[0] ?? "owner"] ?? META.owner!;
  return (
    <div className="flex min-h-screen items-center justify-center bg-hero px-4">
      <div className="surface-card w-full max-w-md p-8 text-center">
        <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-chip text-secondary"><Lock className="size-6" /></span>
        <h1 className="mt-5 text-xl font-bold">{t(`This area is for ${m.en}`, `هذه المساحة مخصصة لـ ${m.ar}`)}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{t("Your account does not have access to this workspace.", "حسابك لا يملك صلاحية الوصول إلى هذه المساحة.")}</p>
        <div className="mt-6 flex justify-center"><Button onClick={() => navigate({ to: home as never })}>{t("Back to my workspace", "العودة لمساحتي")}</Button></div>
      </div>
    </div>
  );
}
