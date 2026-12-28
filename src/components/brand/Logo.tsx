import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";

/** EspressoOS "E" mark, cropped from the brand artwork. Light version on dark surfaces. */
export function CupMark({ className }: { className?: string }) {
  const light = className?.includes("text-sand") || className?.includes("text-on-dark");
  return (
    <img
      src={light ? "/logo-mark-light.webp" : "/logo-mark.webp"}
      alt=""
      aria-hidden
      className={cn("object-contain", className)}
    />
  );
}

export function Logo({ className, tone = "dark", to = "/" }: { className?: string; tone?: "dark" | "light"; to?: string }) {
  return (
    <Link to={to} className={cn("inline-flex items-center", className)} aria-label="EspressoOS">
      <img
        src={tone === "light" ? "/logo-lockup-light.webp" : "/logo-lockup.webp"}
        alt="EspressoOS"
        className="h-9 w-auto object-contain"
      />
    </Link>
  );
}
