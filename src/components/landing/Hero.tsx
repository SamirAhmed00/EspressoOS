import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, PlayCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import leavesLeft from "@/assets/lp/hero-corner-leaves-left.webp";
import leavesRight from "@/assets/lp/hero-corner-leaves-right.webp";
import cupLeft from "@/assets/lp/hero-corner-cup-left.webp";
import cupRight from "@/assets/lp/hero-corner-cup-right.webp";
import cinnamon from "@/assets/lp/hero-cinnamon.webp";
import splashLeft from "@/assets/lp/hero-splash-left.webp";
import splashRight from "@/assets/lp/hero-splash-right.webp";
import laptop from "@/assets/lp/hero-laptop.webp";
import laptopRtl from "@/assets/lp/hero-laptop-rtl-front.webp";
import phone from "@/assets/lp/hero-phone-tight.webp";
import phoneAvif from "@/assets/lp/hero-phone-tight.avif";
import podium from "@/assets/lp/hero-podium.webp";
import podiumRtl from "@/assets/lp/hero-podium-rtl.webp";
import { heroResponsive } from "./heroResponsive";

const seq = (n: number) => ({ "--seq": n }) as CSSProperties;

export function Hero() {
  const { t, dir } = useI18n();
  const rtl = dir === "rtl";
  const [phase, setPhase] = useState<"intro" | "exiting" | "ready">("intro");
  const scene = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let active = true;
    let exitTimer = 0;
    let minimumTimer = 0;
    let maximumTimer = 0;
    // The intro is already visible in the server-rendered HTML before hydration.
    const firstPaint = performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? performance.now();
    const elapsed = Math.max(0, performance.now() - firstPaint);
    const minimum = new Promise<void>((resolve) => { minimumTimer = window.setTimeout(resolve, Math.max(0, 2000 - elapsed)); });
    const images = [...(scene.current?.querySelectorAll("img") ?? [])];
    const decoded = Promise.all(images.map((image) => image.decode().catch(() => {})));
    const maximum = new Promise<void>((resolve) => { maximumTimer = window.setTimeout(resolve, Math.max(0, 6000 - elapsed)); });
    void Promise.all([minimum, Promise.race([decoded, maximum])]).then(() => {
      if (!active) return;
      setPhase("exiting");
      exitTimer = window.setTimeout(() => { if (active) setPhase("ready"); }, 320);
    });
    return () => {
      active = false;
      window.clearTimeout(minimumTimer);
      window.clearTimeout(maximumTimer);
      window.clearTimeout(exitTimer);
    };
  }, []);
  const laptopSizes = "(min-width: 1024px) min(60.16vw, 934px), 84vw";
  const podiumSizes = "(min-width: 1024px) min(64vw, 994px), 100vw";
  return (
    <section id="home" className={`landing-hero-stage w-full pt-[72px]${phase === "ready" ? " is-presented" : ""}`}>
      {phase !== "ready" && <div className={`landing-intro${phase === "exiting" ? " is-exiting" : ""}`} aria-hidden="true">
        <div className="landing-intro-copy">
          <p className="landing-intro-brand" dir="ltr"><span>Espresso</span>{" "}<span className="landing-intro-os">OS</span></p>
          <p lang="ar" dir="rtl">مكسب أكتر، وهدر أقل.</p>
          <p lang="en" dir="ltr">More profit, less waste.</p>
        </div>
      </div>}
      <div className="landing-hero">
        <div className="landing-hero-copy">
          <span style={seq(0)} className="hero-seq inline-block rounded-full bg-sand px-5 py-2 text-xs font-bold text-primary shadow-sm sm:text-sm">
            {t("Built for cafe owners", "معمول مخصوص لأصحاب الكافيهات")}
          </span>
          <h1 style={seq(1)} className="hero-seq landing-hero-title font-bold text-ink">
            {t("More Profit", "مكسب أكتر")}
            <br />
            {t("Less Waste, Less Loss", "هدر أقل، خسارة أقل")}
            <span className="landing-hero-script block font-script font-semibold text-primary">
              {t("And Full Control of Your Cafe.", "وسيطرة كاملة على كافيهك.")}
            </span>
          </h1>
          <p style={seq(2)} className="hero-seq landing-hero-description text-ink/85">
            {t(
              "QR table ordering, paid WiFi, bills and stock — one connected system so you can focus on what you love.",
              "الطلب من الترابيزة بالـQR، والواي فاي المدفوع، والفواتير، والمخزن — كله في سيستم واحد، وانت فاضي للي بتحبه.",
            )}
          </p>
          <div style={seq(3)} className="hero-seq landing-hero-actions">
            <Button asChild variant="hero" size="lg">
              <a href="#features">
                {t("Explore EspressoOS", "اعرف EspressoOS أكتر")}
                <ArrowRight className="flip-rtl" />
              </a>
            </Button>
            <Button asChild variant="ghost" size="lg" className="text-primary">
              <Link to="/get-started">
                <PlayCircle />
                {t("Try it now", "جرّبه الآن")}
              </Link>
            </Button>
          </div>
        </div>
        <span style={seq(0)} className="hero-vis hero-vis-fade landing-hero-decor landing-hero-leaves-desktop">
          <img src={rtl ? leavesLeft : leavesRight} srcSet={rtl ? heroResponsive.leavesLeft : heroResponsive.leavesRight} sizes="(min-width: 1024px) 14vw, (max-width: 472px) 18vw, 85px" alt="" />
        </span>
        <span style={seq(3)} className="hero-vis hero-vis-fade landing-hero-decor landing-hero-corner">
          <img src={rtl ? cupRight : cupLeft} srcSet={rtl ? heroResponsive.cupRight : heroResponsive.cupLeft} sizes={rtl ? "(min-width: 1024px) min(10vw, 155px), 16vw" : "(min-width: 1024px) min(8vw, 120px), 16vw"} alt="" />
        </span>
        <div className="landing-hero-scene" ref={scene}>
          <picture>
            <source type="image/avif" srcSet={rtl ? heroResponsive.podiumRtlAvif : heroResponsive.podiumAvif} sizes={podiumSizes} />
            <img src={rtl ? podiumRtl : podium} srcSet={rtl ? heroResponsive.podiumRtl : heroResponsive.podium} sizes={podiumSizes} alt="" fetchPriority="auto" style={seq(0)} className="hero-vis hero-vis-fade landing-hero-podium" />
          </picture>
          <picture>
            <source type="image/avif" srcSet={rtl ? heroResponsive.laptopRtlAvif : heroResponsive.laptopAvif} sizes={laptopSizes} />
            <img data-device src={rtl ? laptopRtl : laptop} srcSet={rtl ? heroResponsive.laptopRtl : heroResponsive.laptop} sizes={laptopSizes} fetchPriority="high" alt={t("EspressoOS owner dashboard on a laptop", "شاشة صاحب الكافيه في EspressoOS على لابتوب")} style={seq(1)} className="hero-vis landing-hero-laptop" />
          </picture>
          <picture>
            <source type="image/avif" srcSet={phoneAvif} />
            <img data-device src={phone} fetchPriority="auto" alt={t("EspressoOS guest ordering on a phone", "الطلب من الموبايل بـEspressoOS")} style={seq(2)} className="hero-vis landing-hero-phone" />
          </picture>
        </div>
        <span style={seq(2)} className="hero-vis hero-vis-fade landing-hero-decor landing-hero-splash">
          <img src={rtl ? splashRight : splashLeft} srcSet={rtl ? heroResponsive.splashRight : heroResponsive.splashLeft} sizes="(min-width: 1024px) min(11vw, 160px), min(18vw, 100px)" alt="" />
        </span>
        <span style={seq(3)} className="hero-vis hero-vis-fade landing-hero-decor landing-hero-cinnamon">
          <img src={cinnamon} srcSet={heroResponsive.cinnamon} sizes="(min-width: 1024px) min(15vw, 220px), min(22vw, 125px)" alt="" />
        </span>
      </div>
    </section>
  );
}
