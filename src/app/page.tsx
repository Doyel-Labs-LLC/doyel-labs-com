import type { Metadata } from "next";
import Link from "next/link";
import { Body, Eyebrow, GhostLink, H2, Page, Section, Split } from "@/components/chrome";
import { textLink } from "@/components/button-styles";
import { ContactWidget } from "@/components/contact-modal";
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
        <img className="studio-landscape" src="/media/generated/about-casper.jpg" srcSet="/media/generated/about-casper.webp 960w, /media/generated/about-casper.jpg 1600w" sizes="100vw" alt="" width="1600" height="1200" fetchPriority="high" />
        <p className="hero-in hero-in--1 text-[12px] font-semibold uppercase tracking-[0.18em]">
          <span className="accent-bar" aria-hidden="true" />
          Independent software studio
        </p>
        <h1 className="hero-in hero-in--2 mt-6 font-display">
          Software for <br /><em>work &amp; play.</em>
        </h1>
        <p className="hero-in hero-in--3 mt-6 max-w-[460px] text-[18px] leading-relaxed md:text-lead">
          Doyel Labs makes software for running a business, organizing family life and taking a break.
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
        <div className="mb-9 flex items-center gap-8">
          <h2 className="font-display text-h2Sm md:text-h2">Our products</h2>
          <span className="h-px flex-1 bg-line2" />
        </div>
        <ProductCatalog />
      </section>

      <Section id="services" className="reveal studio-services">
        <div>
          <Eyebrow>Client services</Eyebrow>
          <H2>Work with <em>Doyel Labs.</em></H2>
          <Body>{development}</Body>
          <div className="mt-7 flex flex-wrap items-center gap-5">
            <ContactWidget label="Discuss a project" />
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

      <Section className="reveal">
        <Split reverse visual={
          <img src="/media/websites/steadfast-hero-v2-1120.webp" alt="SteadFast Transportation website"
            width={1120} height={630} className="w-full rounded-card shadow-lift" />
        }>
          <Eyebrow>Client work</Eyebrow>
          <h2 className="mt-4 font-display text-h2Sm lg:text-h2">SteadFast Transportation</h2>
          <Body>
            This Montana operator needed a way to check driver wages and prepare pay runs. We built a private payroll workspace alongside its public website.
          </Body>
          <p className="mt-4 text-sm text-muted">Doyel Labs’ founder also owns SteadFast Transportation.</p>
          <div className="mt-7"><GhostLink href="/work/" small>Read the case study</GhostLink></div>
        </Split>
      </Section>
    </Page>
  );
}
