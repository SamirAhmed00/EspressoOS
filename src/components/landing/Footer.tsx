import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Mail, MessageCircle, Instagram, Facebook } from "lucide-react";
import { toast } from "sonner";
import { Reveal } from "@/components/brand/Reveal";
import { useI18n } from "@/lib/i18n";
import assetFooterFooterBg from "@/assets/lp/footer-footer-bg.webp";

export function Footer() {
  const { t } = useI18n();
  const [email, setEmail] = useState("");
  const cols = [
    { title: t("Platform", "المنصة"), links: [[t("Features", "المميزات"), "#features"], [t("QR ordering", "الطلب بالـQR"), "#our-story"], [t("Pricing", "الأسعار"), "#pricing"], [t("Get started", "ابدأ الآن"), "/get-started"]] },
    { title: t("Company", "الشركة"), links: [[t("Our Story", "قصتنا"), "#our-story"], [t("FAQ", "أسئلة بتتكرر"), "#faq"], [t("Get started", "ابدأ دلوقتي"), "/get-started"]] },
    { title: t("Support", "الدعم"), links: [[t("Help centre", "المساعدة"), "#faq"], ["Espressoos215@gmail.com", "mailto:Espressoos215@gmail.com"]] },
  ] as const;
  return (
    <footer className="relative mt-8 overflow-hidden bg-primary text-on-dark">
      <img src={assetFooterFooterBg} alt="" className="decor-mirror-rtl absolute inset-0 z-0 h-full w-full object-cover" loading="lazy" />
      <Reveal variant="soft" className="container-page relative z-10 grid gap-10 py-14 lg:grid-cols-[1.2fr_2fr_1.3fr] lg:gap-0">
        <div className="lg:pe-8">
          <Link to="/" aria-label="EspressoOS" className="inline-flex items-center"><img src="/logo-lockup-light.webp" alt="EspressoOS" loading="lazy" className="h-11 w-auto object-contain" /></Link>
          <p className="mt-5 max-w-xs text-sm leading-7 text-on-dark/85">{t("A smarter way to run your café. Orders, bills, WiFi, stock and insight — all in one place.", "طريقة أسهل تدير بيها كافيهك. الطلبات والفواتير والواي فاي والمخزن والتقارير — كله في مكان واحد.")}</p>
          <ul className="mt-5 flex gap-3">
            {[Facebook, MessageCircle, Instagram].map((Icon, i) => (
              <li key={i}><span className="grid size-9 place-items-center rounded-lg bg-on-dark text-primary transition-colors hover:bg-sand"><Icon className="size-4" aria-hidden /></span></li>
            ))}
          </ul>
        </div>
        <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 sm:gap-0">
          {cols.map((c) => (
            <nav key={c.title} aria-label={c.title} className="sm:border-s sm:border-sand/25 sm:px-5">
              <h3 className="text-sm font-bold">{c.title}</h3>
              <ul className="mt-4 space-y-3 text-sm text-on-dark/80">
                {c.links.map(([label, href]) => (
                  <li key={href + label}>
                    {href.startsWith("/") ? <Link to={href as "/"} className="transition-colors hover:text-sand">{label}</Link> : <a href={href} className="transition-colors hover:text-sand">{label}</a>}
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
        <div className="lg:border-s lg:border-sand/25 lg:ps-8">
          <h3 className="text-base font-bold">{t("Stay in the loop", "خليك متابع")}</h3>
          <p className="mt-3 text-sm leading-6 text-on-dark/85">{t("Product updates and café tips, once a month.", "آخر الأخبار ونصايح للكافيهات، مرة في الشهر.")}</p>
          <form
            className="mt-4 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (!/^\S+@\S+\.\S+$/.test(email)) { toast.error(t("Enter a valid email address.", "اكتب إيميل صح.")); return; }
              setEmail("");
              toast.success(t("Subscribed (demo) — no email will be sent.", "اشتركت (تجريبي) — مش هيوصلك إيميل."));
            }}
          >
            <label className="sr-only" htmlFor="nl">{t("Email", "الإيميل")}</label>
            <div className="relative flex-1">
              <Mail className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-primary/60" />
              <input id="nl" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t("you@cafe.com", "you@cafe.com")} className="h-11 w-full rounded-xl bg-on-dark ps-9 pe-3 text-sm text-ink placeholder:text-ink/50 focus-visible:outline-2 focus-visible:outline-sand" />
            </div>
            <button className="press h-11 rounded-xl bg-sand px-4 text-sm font-bold text-primary hover:bg-cream">{t("Subscribe", "اشترك")}</button>
          </form>
        </div>
      </Reveal>
      <div className="relative z-10 border-t border-sand/20">
        <p className="container-page flex flex-wrap items-center justify-center gap-x-2 gap-y-1 py-5 text-center text-sm text-on-dark/80">
          <span>© 2026</span>
          <span dir="ltr" className="bg-gradient-to-r from-white via-sand to-secondary bg-clip-text text-2xl font-extrabold tracking-tight text-transparent">EspressoOS</span>
          <span>{t("All rights reserved.", "كل الحقوق محفوظة.")}</span>
          <span>{t("In partnership with", "بالشراكة مع")}</span>
          <span dir="ltr" className="bg-gradient-to-r from-purple-400 via-fuchsia-300 to-white bg-clip-text text-2xl font-extrabold tracking-tight text-transparent">SpaceTech</span>
        </p>
      </div>
    </footer>
  );
}
