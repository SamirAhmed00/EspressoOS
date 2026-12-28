import { createFileRoute } from "@tanstack/react-router";
import { useRef } from "react";
import { useLandingMotion } from "@/components/landing/useLandingMotion";
import { Navbar } from "@/components/landing/Navbar";
import { Hero } from "@/components/landing/Hero";
import { TrustBar } from "@/components/landing/TrustBar";
import { Features } from "@/components/landing/Features";
import { OurStory } from "@/components/landing/OurStory";
import { AppShowcase } from "@/components/landing/AppShowcase";
import { Testimonials } from "@/components/landing/Testimonials";
import { Pricing } from "@/components/landing/Pricing";
import { Faq } from "@/components/landing/Faq";
import { Footer } from "@/components/landing/Footer";
import { FinalCta } from "@/components/landing/FinalCta";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "EspressoOS — More customers, happier guests, a bigger café" },
      { name: "description", content: "QR table ordering, paid WiFi billing, Cash/Online/Hybrid bills, inventory alerts and AI insights for cafés in Egypt." },
      { property: "og:title", content: "EspressoOS — Smart café ordering & operations" },
      { property: "og:description", content: "One connected system for QR ordering, WiFi, bills, stock and insight." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Landing,
});

function Landing() {
  const page = useRef<HTMLDivElement>(null);
  useLandingMotion(page);
  return (
    <div className="landing-page" ref={page}>
      <Navbar />
      <main>
        <Hero />
        <TrustBar />
        <Features />
        <OurStory />
        <AppShowcase />
        <Testimonials />
        <Pricing />
        <Faq />
        <FinalCta />
      </main>
      <Footer />
    </div>
  );
}
