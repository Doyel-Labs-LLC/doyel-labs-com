import type { Metadata } from "next";
import {
  Body,
  Checks,
  Close,
  Eyebrow,
  GhostLink,
  Grid2,
  H1,
  H2,
  Lead,
  Page,
  Section,
  Split,
} from "@/components/chrome";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { PayrollAuditFrame } from "@/components/frames/payroll-audit";
import { PayrollBatchFrame } from "@/components/frames/payroll-batch";
import { WebsiteSteadfastFrame } from "@/components/frames/websites-preview";
import { Photo } from "@/components/photo";
import { ProductCatalog } from "@/components/product-card";
import { Quote } from "@/components/quote";
import { steadfastCase } from "@/lib/demo/websites";
import { baiDisclaimer, site } from "@/lib/site";
import { steadfastTestimonial } from "@/lib/testimonials";

export const metadata: Metadata = {
  title: "SteadFast Transportation case study",
  description: `A website and a private payroll workspace for ${steadfastCase.name}, a USPS route operator in Montana.`,
  alternates: { canonical: `https://${site.domain}/work/` },
  openGraph: {
    title: "Work — what we built for SteadFast | Doyel Labs",
    description: `See how ${steadfastCase.name} checks contractor wages and prepares pay runs.`,
    url: `https://${site.domain}/work/`,
    type: "website",
  },
};

export default function Work() {
  return (
    <Page>
      <Breadcrumbs items={[{ name: "Client work", href: "/work/" }]} />

      {/* 1. HERO */}
      <section className="hero-glow pt-4">
        <div className="grid grid-cols-1 items-center gap-12 [&>*]:min-w-0 md:grid-cols-[minmax(0,7fr)_minmax(0,6fr)] md:gap-10 lg:gap-16">
          <div>
            <div className="hero-in hero-in--1">
              <Eyebrow>Client work</Eyebrow>
            </div>
            <div className="hero-in hero-in--2">
              <H1>
                SteadFast <span className="text-accent block text-[clamp(32px,4.7vw,66px)]">Transportation</span>
              </H1>
            </div>
            <div className="hero-in hero-in--3">
              <Lead>
                A public website for a Montana transportation company and a private workspace for the people who run payroll.
              </Lead>
            </div>
            <div className="hero-in hero-in--4 mt-8">
              <GhostLink href="#payroll" small>Explore the payroll workspace</GhostLink>
            </div>
          </div>
          <div className="hero-in hero-in--5 tilt-scene">
            <div className="tilt">
              <WebsiteSteadfastFrame />
            </div>
          </div>
        </div>
      </section>

      {/* 2. STEADFAST */}
        <Section className="reveal" id="steadfast">
          <Split visual={<Photo name="work-steadfast-context" fallback="flow" alt="A two-lane highway across Montana at dawn with a single delivery vehicle in the distance" className="mx-auto max-w-md" />}>
            <Eyebrow>Client · Transportation</Eyebrow>
            <H2>One domain, two audiences.</H2>
            <Body>
              SteadFast runs USPS delivery routes across rural Montana and North Dakota. Contractors can find route information on the website. Staff sign in to check wages, prepare pay stubs and review changes.
            </Body>
            <Checks items={steadfastTestimonial.scope} />
            <div className="mt-8">
              <GhostLink href={steadfastCase.liveUrl} external small>
                See the live site
              </GhostLink>
            </div>
          </Split>
        </Section>

      {/* 3. IN THEIR WORDS */}
        <Section className="reveal">
          <Eyebrow>In their words</Eyebrow>
          <H2>What SteadFast said about the work.</H2>
          <div className="mt-8 max-w-3xl">
            <Quote t={steadfastTestimonial} full />
          </div>
        </Section>

      {/* 4. INSIDE THE PAYROLL WORKSPACE */}
        <Section className="reveal" id="payroll">
          <Eyebrow>Inside the payroll workspace</Eyebrow>
          <H2>Pay runs and audit history.</H2>
          <Body>These examples use sample data to protect employee privacy.</Body>
          <div className="mt-10">
            <Grid2>
              <PayrollBatchFrame />
              <PayrollAuditFrame />
            </Grid2>
          </div>
        </Section>

      {/* 5. IN THE LAB */}
        <Section className="reveal" id="lab">
          <Eyebrow>Doyel Labs</Eyebrow>
          <H2>Our products</H2>
          <div className="mt-10"><ProductCatalog /></div>
          <p className="mt-6 max-w-prose text-[12px] leading-relaxed text-muted">{baiDisclaimer}</p>
        </Section>

      {/* 6. CLOSE */}
      <Close title="Want something like this for your business?">
        Tell us which part of your work takes the most time. We’ll talk through what software could help.
      </Close>
    </Page>
  );
}
