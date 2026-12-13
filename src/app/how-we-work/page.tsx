import type { Metadata } from "next";
import Link from "next/link";
import {
  AccentChip,
  Body,
  Card,
  Close,
  Eyebrow,
  Faq,
  Feature,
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
import { Illus } from "@/components/illus";
import { Photo } from "@/components/photo";
import { carePlan, customSoftware, response, websiteBuild } from "@/lib/offer";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "How we work on client projects",
  description: `How we use AI to develop custom software and websites. Direct contact, a written quote and ownership of your code.`,
  alternates: { canonical: `https://${site.domain}/how-we-work/` },
  openGraph: {
    title: "How we work | Doyel Labs",
    description: `Custom software ${customSoftware.fromLabel} and websites for ${websiteBuild.priceLabel}. Learn about pricing, ownership and support.`,
    url: `https://${site.domain}/how-we-work/`,
    type: "website",
  },
};

const faq = [
  {
    q: "What if I don't know what I need?",
    a: "That's normal. Tell us what your business does and what's slow or annoying right now. The call is where a rough idea turns into a plan. If what you need is outside what we do, we'll say so.",
  },
  {
    q: "Do you work outside Wyoming and Montana?",
    a: "Yes. We work with businesses anywhere in the United States, by phone and video. Nothing about the build needs us in the same room.",
  },
  {
    q: "What if I need a change after launch?",
    a: `Small edits are included in the care plan, ${carePlan.priceLabel} a month. Anything larger gets a written quote first. Either way, call the same number and you get the same person.`,
  },
  {
    q: "Can I cancel?",
    a: `We refund the website deposit if you cancel before work starts. You can cancel the care plan any month. For custom software, your written agreement sets out what you owe at each stage.`,
  },
  {
    q: "Who am I talking to?",
    a: "You’ll speak directly with someone at Doyel Labs about your goals, feedback and support requests.",
  },
] as const;

const faqSchema = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: faq.map((f) => ({
    "@type": "Question",
    name: f.q,
    acceptedAnswer: { "@type": "Answer", text: f.a },
  })),
};

export default function HowWeWork() {
  return (
    <Page>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }} />
      <Breadcrumbs items={[{ name: "How we work", href: "/how-we-work/" }]} />

      {/* 1. HERO */}
      <section className="hero-glow pt-4">
        <div className="grid grid-cols-1 items-center gap-12 [&>*]:min-w-0 md:grid-cols-[minmax(0,7fr)_minmax(0,6fr)] md:gap-10 lg:gap-16">
          <div>
            <div className="hero-in hero-in--1">
              <Eyebrow>How we work</Eyebrow>
            </div>
            <div className="hero-in hero-in--2">
              <H1>
                From first call <span className="text-accent">to launch.</span>
              </H1>
            </div>
            <div className="hero-in hero-in--3">
              <Lead>
                You work directly with someone at Doyel Labs to agree on a plan and price.
                AI writes most of the code. We test the software, review your feedback and decide together when it’s ready.
              </Lead>
            </div>
            <div className="hero-in hero-in--4 mt-8 flex flex-wrap items-center gap-3">
              <ContactWidget label="Discuss a project" />
              <GhostLink href="#money" small>
                See project pricing
              </GhostLink>
            </div>
            <div className="hero-in hero-in--5 mt-8 flex flex-wrap gap-2">
              <AccentChip>Fixed prices</AccentChip>
              <AccentChip>Never hourly</AccentChip>
              <AccentChip>You own the code</AccentChip>
            </div>
          </div>
          <div className="hero-in hero-in--5 tilt-scene">
            <div className="tilt">
              <Photo name="how-we-work-scope" fallback="scope" alt="A one-page written scope on a wooden table beside a coffee mug" className="mx-auto max-w-md" priority />
            </div>
          </div>
        </div>
      </section>

      {/* 2. THE STEPS */}
        <Section className="reveal" id="steps">
          <Eyebrow>The steps</Eyebrow>
          <H2>What to expect.</H2>
          <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-5">
            <Feature step="01" title="You reach out">
              Form, email, or phone. A person reads it and replies {response.window}, {response.usually}.
            </Feature>
            <Feature step="02" title="We talk">
              A short orientation call about your business. Listening, no pitch, no obligation. If it&apos;s a website, we
              collect your content on the call.
            </Feature>
            <Feature step="03" title="You get it in writing">
              For websites, the price is already public: {websiteBuild.priceLabel}. For software, a written scope and a
              fixed price within one business day of the call.
            </Feature>
            <Feature step="04" title="We build">
              Websites go live in {websiteBuild.turnaround} after your content is in. Software shows progress you can see
              every business day.
            </Feature>
            <Feature step="05" title="After launch">
              Call or email us for changes. We also offer an optional care plan for websites.
            </Feature>
          </div>
        </Section>

      {/* 3. MONEY */}
        <Section className="reveal" id="money">
          <Eyebrow>Project pricing</Eyebrow>
          <H2>Every price is fixed and written down first.</H2>
          <Body>
            We’ll confirm the scope and price with you before starting. If you request extra work, we’ll quote it separately.
          </Body>
          <div className="mt-10">
            <Grid2>
              <Card title={`Custom software — ${customSoftware.fromLabel}`}>
                {customSoftware.billing} We’ll send a written quote within one business day of our call.
              </Card>
              <Card title={`Websites — ${websiteBuild.priceLabel}, ${websiteBuild.terms}`}>
                {websiteBuild.depositLabel}. The whole price for five pages on your own domain.{" "}
                <Link href="/websites/" className="text-accent underline decoration-accentDim underline-offset-4 hover:text-accentInk">
                  What&apos;s included
                </Link>
              </Card>
              <Card title={`Care plan — ${carePlan.priceLabel} per month`}>
                Hosting, backups, monitoring, and small edits. Optional. {carePlan.cancel}
              </Card>
              <Card title="What's never charged">
                The first call. Small questions by email. A quote. You only pay for work you agreed to in writing.
              </Card>
            </Grid2>
          </div>
        </Section>

      {/* 4. OWNERSHIP */}
        <Section className="reveal" id="ownership">
          <Split visual={<Illus name="keys" className="mx-auto max-w-sm" />}>
            <Eyebrow>Ownership</Eyebrow>
            <H2>Your code and accounts belong to you.</H2>
            <Body>
              The code, the domain, and the accounts it runs in are yours from the start. Your domain sits on your own
              registrar. Nothing is locked in a format only we can open.
            </Body>
            <Body>
              If you decide to move, we’ll hand over your files and help you transfer them without an exit fee.
            </Body>
          </Split>
        </Section>

      {/* 5. FAQ */}
        <Section className="reveal" id="faq">
          <Eyebrow>Questions people ask</Eyebrow>
          <H2>Before you send that first message.</H2>
          <div className="max-w-3xl">
            <Faq items={faq} />
          </div>
        </Section>

      {/* 6. CLOSE */}
      <Close title="Start with one paragraph about your business.">
        Tell us what you’d like to change. We’ll reply with a time to talk.
      </Close>
    </Page>
  );
}
