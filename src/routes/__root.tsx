import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { type ReactNode } from "react";
import { DirectionProvider } from "@radix-ui/react-direction";

import appCss from "../styles.css?url";
import { I18nProvider, readLang, useI18n, type Lang } from "@/lib/i18n";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";

function NotFoundComponent() {
  const { t } = useI18n();
  return (
    <div className="flex min-h-screen items-center justify-center bg-hero px-4">
      <div className="max-w-md text-center">
        <p className="font-script text-6xl text-secondary">404</p>
        <h1 className="mt-4 text-2xl font-bold text-foreground">{t("Page not found", "الصفحة غير موجودة")}</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {t("The page you're looking for doesn't exist or has been moved.", "الصفحة التي تبحث عنها غير موجودة أو تم نقلها.")}
        </p>
        <div className="mt-6 flex justify-center gap-2">
          <Link to="/" className="press inline-flex h-11 items-center rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary-deep">
            {t("Go home", "الرئيسية")}
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">This page didn't load · لم يتم تحميل الصفحة</h1>
        <p className="mt-2 text-sm text-muted-foreground">Something went wrong. Try again or head back home.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => { router.invalidate(); reset(); }}
            className="inline-flex h-10 items-center justify-center rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary-deep"
          >
            Try again
          </button>
          <a href="/" className="inline-flex h-10 items-center justify-center rounded-xl border border-input bg-background px-4 text-sm font-medium text-foreground hover:bg-accent">
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  beforeLoad: async () => ({ lang: await readLang() }),
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { name: "theme-color", content: "#4A2311" },
      { title: "EspressoOS — Smart café ordering, billing & insight" },
      { name: "description", content: "EspressoOS is a multi-tenant café platform for Egypt: QR table ordering, paid WiFi, Cash/Online/Hybrid bills, inventory and insights." },
      { name: "author", content: "EspressoOS" },
      { property: "og:title", content: "EspressoOS — Smart café ordering, billing & insight" },
      { property: "og:description", content: "QR ordering, paid WiFi, reconciled bills, inventory and AI insights for cafés in Egypt." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: "/favicon.ico", sizes: "16x16 24x24 32x32 48x48 64x64", type: "image/x-icon" },
      { rel: "icon", href: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png", sizes: "180x180" },
      { rel: "manifest", href: "/manifest.webmanifest" },
    ],
    scripts: [{ children: "document.documentElement.classList.add('js')" }],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  const { lang } = Route.useRouteContext();
  return (
    <html lang={lang} dir={lang === "ar" ? "rtl" : "ltr"} suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient, lang } = Route.useRouteContext();
  return (
    <QueryClientProvider client={queryClient}>
      <I18nProvider initialLang={lang as Lang}>
        <DirShell>
          <Outlet />
        </DirShell>
      </I18nProvider>
    </QueryClientProvider>
  );
}

function DirShell({ children }: { children: ReactNode }) {
  const { dir } = useI18n();
  return (
    <DirectionProvider dir={dir}>
      <TooltipProvider delayDuration={200}>
        {children}
        <Toaster position={dir === "rtl" ? "top-left" : "top-right"} closeButton />
      </TooltipProvider>
    </DirectionProvider>
  );
}
