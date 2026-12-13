import type { Metadata } from "next";
import Link from "next/link";
import {
  Body,
  Card,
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
import { ContactWidget } from "@/components/contact-modal";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { Photo } from "@/components/photo";
import { textLink } from "@/components/button-styles";
import { development, site } from "@/lib/site";

export const metadata: Metadata = {
  title: `About — ${site.company}, ${site.city}`,
  description: `Meet ${site.company}, an independent software studio founded by ${site.founder} in ${site.city}. Learn about our products and how we use AI.`,
  alternates: { canonical: `https://${site.domain}/about/` },
  openGraph: {
    title: `About | ${site.companyShort}`,
    description: `The story behind our independent software studio in ${site.city}, our products and how we work.`,
    url: `https://${site.domain}/about/`,
    type: "website",
  },
};

const personSchema = {
  "@context": "https://schema.org",
  "@type": "Person",
  "@id": `https://${site.domain}/about/#founder`,
  name: site.founder,
  jobTitle: "Founder",
  worksFor: { "@id": `https://${site.domain}/#organization` },
  email: `mailto:${site.supportEmail}`,
  url: `https://${site.domain}/about/`,
};

const link = textLink;

export default function About() {
  return (
    <Page>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(personSchema) }} />
      <Breadcrumbs items={[{ name: "About", href: "/about/" }]} />

      {/* 1. HERO */}
      <section className="hero-glow pt-4">
        <div className="grid grid-cols-1 items-center gap-12 [&>*]:min-w-0 md:grid-cols-[minmax(0,7fr)_minmax(0,6fr)] md:gap-10 lg:gap-16">
          <div>
            <div className="hero-in hero-in--1">
              <Eyebrow>About Doyel Labs</Eyebrow>
            </div>
            <div className="hero-in hero-in--2">
              <H1>
                A studio in <span className="text-accent">Wyoming.</span>
              </H1>
            </div>
            <div className="hero-in hero-in--3">
              <Lead>
                In {site.founded}, {site.founder} started {site.companyShort} in {site.city}. Our products range from payroll software for postal contractors to a mobile game starring a dachshund.
              </Lead>
            </div>
            <div className="hero-in hero-in--4 mt-8 flex flex-wrap items-center gap-3">
              <GhostLink href="/#products" small>Explore products</GhostLink>
              <ContactWidget label="Contact us" size="small" />
            </div>
          </div>
          <div className="hero-in hero-in--5 tilt-scene">
            <div className="tilt">
              <Photo name="about-casper" fallback="casper" alt="Casper Mountain and the Wyoming plains at golden hour" className="mx-auto max-w-md" priority />
            </div>
          </div>
        </div>
      </section>

      <Section className="reveal" id="why">
        <Split reverse visual={<Photo name="work-steadfast-context" fallback="flow" alt="A delivery vehicle on a Montana highway at dawn" />}>
          <Eyebrow>Where we started</Eyebrow>
          <H2>Payroll on a postal route.</H2>
          <Body>
            Our founder also owns SteadFast Transportation. The company needed a way to check wages, prepare pay runs and keep records for its USPS delivery routes. Those needs shaped the payroll workspace we built for SteadFast.
          </Body>
          <Body>
            Today we’re developing RouteWage for other route operators. We’re also exploring different parts of daily life with ConnectionLoop, BAI Desk and Doxie Drop.
          </Body>
          <div className="mt-6"><Link href="/work/" className={link}>Read the SteadFast story</Link></div>
        </Split>
      </Section>

      <Section className="reveal" id="ai" tone="warm">
        <Eyebrow>How we use AI</Eyebrow>
        <H2>Development and personal support.</H2>
        <Body>{development}</Body>
        <div className="mt-6"><Link href="/how-we-work/" className={link}>How client projects work</Link></div>
      </Section>

      {/* 4. THE FACTS */}
        <Section className="reveal" id="facts">
          <H2>Company details</H2>
          <div className="mt-10">
            <Grid2>
              <Card title="Legal name">
                {site.company}, a Wyoming limited liability company.
              </Card>
              <Card title="Location">{site.city}. Working with businesses anywhere in the United States.</Card>
              <div id="founder"><Card title="Founder">{site.founder} · {site.founded}</Card></div>
              <Card title="Contact">
                <a href={`mailto:${site.supportEmail}`} className={link}>
                  {site.supportEmail}
                </a>{" "}
                or{" "}
                <a href={site.phoneHref} className={link}>
                  {site.phone}
                </a>
                , {site.hours}.
              </Card>
              <Card title="Security disclosures">
                <a href={`mailto:${site.securityEmail}`} className={link}>
                  {site.securityEmail}
                </a>
                . How the site is built and what happens to form data is on the{" "}
                <Link href="/security/" className={link}>
                  security page
                </Link>
                .
              </Card>
            </Grid2>
          </div>
        </Section>

    </Page>
  );
}
