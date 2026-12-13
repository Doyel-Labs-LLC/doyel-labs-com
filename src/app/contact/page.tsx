import type { Metadata } from "next";
import Link from "next/link";
import {
  Card,
  Eyebrow,
  H1,
  Lead,
  Page,
} from "@/components/chrome";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { ContactPageForm } from "@/components/contact-page-form";
import { response } from "@/lib/offer";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Contact",
  description: `Contact ${site.company}. Ask about a product or discuss a project. We reply ${response.window}, ${response.usually}. Call ${site.phone}, ${site.hoursShort}.`,
  alternates: { canonical: `https://${site.domain}/contact/` },
  openGraph: {
    title: "Contact Doyel Labs",
    description: `Contact ${site.company}. Ask about a product or discuss a project. We reply ${response.window}, ${response.usually}. Call ${site.phone}, ${site.hoursShort}.`,
    url: `https://${site.domain}/contact/`,
  },
};

const link = "text-ink underline decoration-accentDim underline-offset-4 hover:text-accentInk";

export default function Contact() {
  return (
    <Page>
      <Breadcrumbs items={[{ name: "Contact", href: "/contact/" }]} />

      {/* 1. HERO */}
      <section className="hero-glow pt-4">
        <div className="max-w-3xl">
          <div className="hero-in hero-in--1">
            <Eyebrow>Contact</Eyebrow>
          </div>
          <div className="hero-in hero-in--2">
            <H1>
              Get in <span className="text-accent">touch.</span>
            </H1>
          </div>
          <div className="hero-in hero-in--3">
            <Lead>
              Ask about a product, share feedback or tell us about a project. We’ll reply personally {response.window}, {response.usually}.
            </Lead>
          </div>
        </div>
      </section>

      {/* 2. FORM + DIRECT LINES */}
        <section className="mt-12">
          <h2 className="sr-only">Send a message</h2>
          <div className="grid gap-10 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] md:gap-16">
            <div>
              <ContactPageForm />
            </div>
            <div className="grid content-start gap-5">
              <Card title="Call">
                <a href={site.phoneHref} className={link}>
                  {site.phone}
                </a>
                <br />
                {site.hours}. If it goes to voicemail, leave a message and we’ll call you back.
              </Card>
              <Card title="Email">
                <a href={`mailto:${site.supportEmail}`} className={link}>
                  {site.supportEmail}
                </a>
                <br />
                For product support, include the name of the app and what happened.
              </Card>
              <Card title="Security disclosures">
                <a href={`mailto:${site.securityEmail}`} className={link}>
                  {site.securityEmail}
                </a>
                <br />
                Found a problem with this site? See{" "}
                <Link href="/security/" className={link}>
                  how we handle reports
                </Link>
                .
              </Card>
            </div>
          </div>
      </section>
    </Page>
  );
}
