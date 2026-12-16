---
kind: privacy
version: 2026-12-16
title: Privacy Policy
under_review: true
---

# Doyel Labs Privacy Policy

This policy belongs to Doyel Labs LLC, a Wyoming limited liability company in Casper, Wyoming.
It covers what happens to your information when you visit `doyel-labs.com`, when you contact
us, and when we build or host software for you. BAI has its own privacy notice at
`/legal/bai/privacy/`; ConnectionLoop's notice ships inside the app.

## When you visit this website

We use website traffic reports to improve the site. Our contact form and
visitor measurements are separate. The following sections explain what we
collect, how long we keep it and the choices you have.

<!-- analytics:plausible -->
The public pages on `doyel-labs.com` use **Plausible Analytics** (plausible.io). It is the
only visitor analytics provider selected for this website.

- Plausible is cookieless: it sets no cookies on your device and stores no cross-session
  identifier.
- Plausible records page views, referrers, screen sizes, browsers, and coarse country from
  your IP address, which is discarded after the request.
- It does not record mouse movement, keystrokes, form values, page content, or replay
  sessions, and it is never used for advertising.
<!-- /analytics -->

<!-- analytics:cloudflare -->
The public pages on `doyel-labs.com` use **Cloudflare Web Analytics**. It is the only
visitor analytics provider selected for this website.

- Cloudflare's browser beacon measures page views, referral information, broad browser,
  device and operating-system categories, approximate country, and page-performance
  timings. These describe website activity, not named visitors.
- The beacon does not use cookies, local storage, persistent browser identifiers, or
  fingerprinting to track people across sites or sessions.
- Cloudflare receives the source IP address when handling a beacon request and states that
  its RUM service discards it at the nearest data center rather than retaining it. Our
  dashboard does not request, display, or store raw IP addresses.
- Cloudflare does not log URL query strings. Our dashboard also removes query strings and
  fragments and shows only referral hosts, never full referral URLs.
- Cloudflare keeps about six months of Web Analytics data. We do not create a separate
  visitor-event database from it.

We use these aggregate reports to understand which pages are useful. We do not use them
for advertising, retargeting, or linking contact inquiries to browsing activity.
Cloudflare's own [RUM privacy information](https://developers.cloudflare.com/speed/observatory/rum-beacon/#privacy-information)
describes its processing.
<!-- /analytics -->

<!-- analytics:none -->
No visitor analytics provider is enabled for this website build.
<!-- /analytics -->

<!-- location:enabled -->
### Approximate city and region counts

We also keep **first-party approximate location counts** for published public pages. When
a page loads, your browser sends one same-origin request containing only the page path,
without query string, fragment, referrer, or cookies. The server validates and then
discards that path. Cloudflare attaches an approximate country, region, and city to the
request from its own network data; we never ask for GPS, a postal address, or coordinates.
VPNs and mobile networks can mislocate activity, and missing locations are grouped as
unknown.

The location tables in our Cloudflare D1 database store only hourly country/region/city counters, a daily
admission total, and the hour collection first received data. These tables never store raw events,
IP addresses, paths, referrers, user agents, visitor IDs, cookies, fingerprints, or
per-person profiles. These are page views, not unique visitors.

Collection honors the Global Privacy Control and Do Not Track signals your browser can send,
stops after 5,000 accepted page views per UTC day, and does not run on preview or
development hostnames. Hourly aggregates are retained for about 31 days and cleaned up
hourly. Cloudflare D1's built-in backups may retain deleted aggregates for up to
30 additional days.

### Product link clicks

When you follow a link to one of our four products, your browser sends only the
product identifier to our website, without cookies or a referrer. We use these
counts to understand interest in each product. We honor Global Privacy Control
and Do Not Track for this measurement. Cloudflare provides the approximate country,
state or region, and city for each click. VPNs and mobile networks can affect
accuracy. We store hourly counts by product and place in Cloudflare D1. Missing
locations are grouped as unknown. These counters contain no IP addresses, precise
coordinates, or visitor IDs. We do not connect them to contact details or browsing
histories. Only the owner can view the reports.
We remove totals older than 31 days on the next recorded click. Cloudflare backups
may retain deleted totals for up to 30 additional days.

### Optional page replays

**You decide each time.** On the homepage and Work page, you can choose
**Help improve this page** near the product catalog. Opening that invitation does
not start a replay. Choose **Allow this replay** to share just this page, or use the separate adult option below. Your browser
first checks availability with our server. This check sends no replay or identifier.
If the check fails, recording stays off.
You can decline or ignore it and use the site normally. Your choice is not saved
for another visit. We honor Do Not Track and Global Privacy Control for replays.
The separate traffic and product counts described above have their own settings.

**Linked visits are optional and for adults only.** If you choose **Allow linked visit**,
an ordinary click through to RouteWage, ConnectionLoop or BAI Desk sends your
first replay. A random code travels in the destination link fragment. The site
removes it and asks again. **Share linked visit** links up to five more minutes
of public website activity to the first replay. Declining, ignoring or discarding
there leaves the first replay separate. You can always visit without sharing.

Only the homepage of each participating product site is eligible, plus the
RouteWage pricing, how it works, compliance and about pages. We include at most
eight product pages and 360 samples across that part of the visit. A click
to open an access form ends and sends that part before the form opens. The
dashboard can show the order of pages, pricing and access or app link clicks,
and counts of replays reaching each step. These counts cannot confirm a
completed sign-up or download. No activity inside the products is included.

The one-use code expires after two minutes. A separate single-use upload code
expires after five and a half minutes. Cloudflare D1 stores only a hash of the
active code with the destination, stage, expiry and a random replay reference.
Uploading consumes the entry. Expired entries cannot be used and are removed
on the next linked handoff. Backup copies may last up to 30 additional days.
No code is used to recognize you on a later visit.

**What the owner sees.** The owner sees an approximate reconstruction of movement
and clicks over a reference image we make from our own public website. The
image comes from our site build. We never take pictures of your screen. Page
layouts may differ from what you saw.
We sample pointer positions, clicks or taps, scroll depth, elapsed time, product
links and the positions of predefined page sections. We combine clicks from shared
replays into heatmaps. The report includes the page name, hour of receipt,
broad device and operating system categories, and approximate country and region.
Network location can be wrong. Even without names, an unusual combination of
activity and location could distinguish a visit.

**What stays out.** Replay does not capture screenshots, video, audio, camera
images, page text, typed keys, form fields, query strings or unrelated sites.
We exclude the contact page, private dashboard, Doxie Drop website and all pages outside the list above. Opening the
Doyel Labs contact form discards an active replay. We do not store IP addresses, raw browser
headers, precise coordinates or city names in replay records. We use no replay
cookies, persistent visitor IDs, advertising integrations or third-party replay
scripts. We do not connect replays to contact inquiries.

**How to stop.** While the replay is active, choose **Discard** to cancel it
before upload or **Stop & send** to finish and share. Your browser holds the
replay in memory until it ends. It attempts one upload when the tab is hidden
or closed, when the viewport width changes substantially or when the replay
reaches five minutes or 360 samples, whichever comes first. Navigating within
the site can discard an unfinished replay. We never resume it automatically.

**Access and retention.** Cloudflare processes the upload for Doyel Labs.
We set each replay to expire automatically in Cloudflare Workers KV after
14 days. The site owner can review it through the access-controlled dashboard.
Heatmaps are calculated during review and are not saved separately. To request
earlier removal, email `support@doyel-labs.com` with the page and approximate
time. Because we do not collect your name or email with a replay, we may not
be able to identify it from an email address alone.

<!-- /location -->

<!-- location:disabled -->
First-party city and region collection is not enabled for this website build.

Product click reports and page replays are disabled in this build.
<!-- /location -->

**No ad pixels.** We do not use Google Analytics, Meta Pixel, Microsoft Clarity
or Hotjar on this site. We do not sell visitor activity or use it for retargeting.

**Hosting.** The site is served by Cloudflare Pages. Cloudflare sees the same connection
data any web host sees (IP address, request headers) and applies its own privacy terms.

**Owner dashboard.** Reports are viewed on a private page protected by
Cloudflare Access, available only to the site owner. Visitor analytics is not collected
on that page.

## When you send the contact form

The form asks for your name (optional), email, what you need help with, a message, and
optionally good times for a call. Sending it triggers the following, and nothing else:

- **Cloudflare Turnstile** checks that a person, not a bot, submitted the form. Turnstile may
  read browser signals to do so; see Cloudflare's privacy policy.
- **A per-address limit** keeps one source from flooding the inbox. It stores a short-lived
  counter keyed to your IP address that expires within five minutes.
- **Resend** (resend.com) delivers the message as an email to `support@doyel-labs.com`, which
  is a Google Workspace mailbox read by people at Doyel Labs, not by an automated system.
- **One automatic receipt.** Resend also sends you a single short email confirming the message
  arrived and when to expect a reply. It does not repeat what you wrote, and nothing else is
  sent unless a person replies to you.

Nothing from the form is written to a database, sold, shared for marketing, or added to a
list. We keep your message in the mailbox for as long as it takes to reply and, if we work
together, for the life of that work plus our normal business-record retention. You can ask
us to delete it at any time.

If you email or call us directly, the same applies.

## When we build or host software for you

**Websites.** If you take the care plan, we host your site. Your visitors' data is governed by
your own privacy notice, which we will write with you. We do not add trackers to your site.
Form submissions on your site go to your inbox, not ours.

**Custom software.** Each build runs in accounts you own, on infrastructure you own, unless
we agree in writing otherwise. Where we operate a system on your behalf, the written scope
names exactly what we hold, for how long, and how you get it back. For payroll workspaces,
see the separate data map at `/legal/payroll-data/`.

Bank routing numbers, account numbers, and card numbers are never stored by software we
build unless the written scope says so and names the safeguards.

## Where

Doyel Labs is based in the United States. Our providers operate networks in multiple
regions and may process information outside your country.

## Your rights

Ask us what we hold about you, ask for a copy, or ask us to delete it: `support@doyel-labs.com`.
We answer within one business day and complete deletion within thirty days, except records
we are required to keep.

## Changes

We update the version date above when this policy changes materially.

## Contact

`support@doyel-labs.com` · (307) 429-0389 · Doyel Labs LLC, Casper, Wyoming.
