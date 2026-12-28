import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { Reveal } from "@/components/brand/Reveal";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";

/** Closing section: one clear next step before the footer, in the same design language. */
export function FinalCta() {
  const { t } = useI18n();
  return (
    <section className="py-16 lg:py-20">
      <div className="container-page">
        <Reveal variant="scale" className="bg-espresso-gradient relative overflow-hidden rounded-3xl px-6 py-12 text-center shadow-pop sm:px-10 lg:py-16">
          <h2 className="text-balance text-3xl font-bold leading-tight text-on-dark sm:text-4xl lg:text-[2.6rem]">
            {t("Ready to run your café the easy way?", "جاهز تدير كافيهك بالطريقة السهلة؟")}
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-base leading-relaxed text-on-dark/85 sm:text-lg">
            {t(
              "Register your café, add your menu and tables, and start taking QR orders in days — not months.",
              "سجّل كافيهك، ضيف المنيو والترابيزات، وابدأ تستقبل طلبات الـQR في كام يوم، مش شهور.",
            )}
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Button asChild variant="cream" size="lg" className="shadow-pop hover:bg-sand">
              <Link to="/get-started">
                {t("Register — start now", "سجّل — ابدأ الآن")}
                <ArrowRight className="flip-rtl" />
              </Link>
            </Button>
            <Button asChild variant="ghost-dark" size="lg" className="ring-1 ring-on-dark/35 hover:bg-on-dark/10">
              <Link to="/login">{t("Login", "تسجيل الدخول")}</Link>
            </Button>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
