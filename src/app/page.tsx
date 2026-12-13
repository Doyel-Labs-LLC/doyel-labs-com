import type { Metadata } from "next";
import Link from "next/link";
import { Body, Eyebrow, GhostLink, H2, Page, Section, Split } from "@/components/chrome";
import { textLink } from "@/components/button-styles";
import { ContactWidget } from "@/components/contact-modal";
import { LabUpdates } from "@/components/lab-updates";
import { ProductCatalog } from "@/components/product-card";
import { customSoftware, websiteBuild } from "@/lib/offer";
import { development, site, studioTitle } from "@/lib/site";

export const metadata: Metadata = {
  title: { absolute: studioTitle },
  alternates: { canonical: `https://${site.domain}/` },
};

export default function Home() {
  return (
    <Page>
      <section className="studio-hero">
        <div className="studio-view" aria-hidden="true">
          <img className="studio-landscape" src="/media/generated/about-casper.jpg" srcSet="/media/generated/about-casper.webp 960w, /media/generated/about-casper.jpg 1600w" sizes="100vw" alt="" width="1600" height="1200" fetchPriority="high" />
        </div>
        <p className="hero-in hero-in--1 text-[12px] font-semibold uppercase tracking-[0.18em]">
          <span className="accent-bar" aria-hidden="true" />
          Independent software studio
        </p>
        <h1 className="mt-6 font-display">
          <span>Software for</span> <br /><em>work &amp; play.</em>
        </h1>
        <p className="hero-in hero-in--3 mt-6 max-w-[460px] text-[18px] leading-relaxed md:text-lead">
          From postal routes to family calendars, Doyel Labs makes software for the workday and the hours in between.
        </p>
        <div className="hero-in hero-in--4 mt-9 flex flex-wrap items-center gap-x-5 gap-y-3 text-[15px] sm:gap-x-7 sm:text-base">
          <a href="#products" className="inline-flex min-h-12 items-center gap-3 rounded-full bg-surface px-4 sm:px-6 font-semibold text-ink transition-colors hover:bg-white">
            Explore products
            <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
              <path d="M10 3v14m-6-6 6 6 6-6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            </svg>
          </a>
          <Link href="/about/" className="py-2 font-semibold underline decoration-white/50 underline-offset-[6px] hover:decoration-white">
            About the studio
          </Link>
        </div>
        <p className="studio-location">
          <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" />
            <circle cx="12" cy="10" r="2.6" />
          </svg>
          {site.city}
        </p>
      </section>

      <section id="products" className="scroll-mt-[-23px] pt-12 md:pt-16">
        <div className="mb-9 flex flex-wrap items-center gap-3 md:gap-8">
          <h2 className="font-display text-h2Sm md:text-h2">Our products</h2>
          <span className="product-rule h-px flex-1 bg-line2" />
          <a href="#updates" className="text-[15px] font-semibold text-accentInk hover:underline">From the Lab <span aria-hidden="true">↓</span></a>
        </div>
        <ProductCatalog />
      </section>

      <LabUpdates />

      <Section className="reveal studio-story">
        <Split reverse visual={
          <img src="/media/generated/work-steadfast-context.webp" alt="A delivery vehicle on an open Montana highway at sunrise"
            width={960} height={720} loading="lazy" className="w-full rounded-card shadow-lift" />
        }>
          <Eyebrow>Our story</Eyebrow>
          <H2>It started with <em>a postal route.</em></H2>
          <Body>
            At SteadFast Transportation, the payroll team had to check each driver’s pay against the wage rate for their route. We built a workspace where staff can review exceptions and prepare pay stubs before payday.
          </Body>
          <Body>
            Our founder, {site.founder}, also owns SteadFast. What we learned there shaped RouteWage, one of four products we develop in {site.city}.
          </Body>
          <div className="mt-7 flex flex-wrap items-center gap-5">
            <GhostLink href="/about/" small>About Doyel Labs</GhostLink>
            <Link href="/work/" className={textLink}>SteadFast case study</Link>
          </div>
        </Split>
      </Section>

      <Section id="services" className="reveal studio-services">
        <div>
          <Eyebrow>Client services</Eyebrow>
          <H2>Work with <em>Doyel Labs.</em></H2>
          <Body>{development}</Body>
          <div className="mt-7 flex flex-wrap items-center gap-5">
            <ContactWidget label="Discuss a project" initialTopic="idea" />
            <Link href="/how-we-work/" className={textLink}>How we work</Link>
          </div>
        </div>
        <div className="divide-y divide-line border-y border-line">
          <div className="py-7">
            <h3 className="font-display text-h3">Custom software</h3>
            <p className="mt-2 text-small text-mute">Internal tools, customer portals and integrations, {customSoftware.fromLabel}. We agree on a fixed price before work begins.</p>
            <Link href="/software/" className={`mt-4 inline-block ${textLink}`}>Explore custom software</Link>
          </div>
          <div className="py-7">
            <h3 className="font-display text-h3">Business websites</h3>
            <p className="mt-2 text-small text-mute">Five pages on your own domain for {websiteBuild.priceLabel}, with optional hosting and ongoing care.</p>
            <Link href="/websites/" className={`mt-4 inline-block ${textLink}`}>See website pricing</Link>
          </div>
        </div>
      </Section>

    </Page>
  );
}
