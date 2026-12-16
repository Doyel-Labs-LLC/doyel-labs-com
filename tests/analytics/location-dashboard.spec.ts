import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import type { LocationReport } from "../../src/lib/location-contract";
import { adaptReport, dateWindow } from "../../server/analytics/provider";
import { reportFixture } from "./fixtures";

const window = dateWindow("7d", new Date("2026-09-22T14:02:00Z"));
const rum = adaptReport(reportFixture(), window, window.to);
const location: LocationReport = {
  status: "ready", source: "first_party_hourly", period: "7d",
  from: window.from, to: window.to, updatedAt: window.to,
  collectionStart: "2026-09-22T12:00:00.000Z", collectionEnabled: true,
  pageViews: 5000, cityCount: 1, countryCount: 1, unknownCityViews: 1, acceptedHours: 2, dailyCap: 5000, cappedDays: ["2026-09-22"],
  places: { rows: [{ country: "US", region: "Wyoming", city: "Casper", pageViews: 4999 }, { country: "?", region: "?", city: "?", pageViews: 1 }], limited: false },
  breakdowns: {
    cities: { rows: [{ country: "US", region: "Wyoming", city: "Casper", pageViews: 4999 }, { country: "?", region: "?", city: "?", pageViews: 1 }], limited: true },
    regions: { rows: [{ country: "US", region: "Wyoming", pageViews: 4999 }, { country: "?", region: "?", pageViews: 1 }], limited: false },
    countries: { rows: [{ country: "US", pageViews: 4999 }, { country: "?", pageViews: 1 }], limited: false },
  },
};

async function intercept(page: Page, locations: unknown = location, provider: unknown = rum, status = 200) {
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.hostname !== "127.0.0.1") return route.abort();
    if (url.pathname === "/api/admin/analytics/locations/") return route.fulfill({ status,
      json: locations && typeof locations === "object" && "period" in locations
        ? { ...locations, period: url.searchParams.get("period") } : locations });
    if (url.pathname === "/api/admin/analytics/") return route.fulfill({ json: provider });
    return route.continue();
  });
}

test("product clicks rank by count, follow the main date range, clear on hide and fail independently", async ({page}) => {
  await intercept(page);
  await page.route("**/api/admin/analytics/products/**", route => {
    const period = new URL(route.request().url()).searchParams.get("period");
    if (period === "24h") return route.fulfill({ status: 503, json: { status: "unavailable" } });
    return route.fulfill({json: {
      from: window.from, to: window.to, period, collectionEnabled: true,
      places: {limited: false, rows: []},
      rows: ["doxiedrop","routewage","connectionloop","bai"].map((product, i) => ({
        product, clicks: period === "30d" ? 0 : [2, 6, 0, 2][i], capped: false,
        trend: period === "30d" || i === 2 ? [] : [{ time: window.from, clicks: [2, 6, 0, 2][i] }],
      })),
    }});
  });
  await page.goto("/admin/analytics/");
  const panel = page.getByRole("region", { name: "Product clicks", exact: true });
  await expect(panel.getByRole("row").nth(1)).toHaveText(/RouteWage660%/);
  await expect(panel.getByRole("row").last()).toHaveText(/Total10100%/);
  for (const width of [1280, 320]) {
    await page.setViewportSize({ width, height: 840 });
    expect(await panel.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await panel.screenshot({path: "test-results/clicks-" + width + ".png"});
  }
  const select = page.getByLabel("Date range (UTC)", {exact:true});
  await select.selectOption("24h");
  await expect(panel.getByText(/Product totals are unavailable/)).toBeVisible();
  await expect(panel.getByRole("table")).toHaveCount(0);
  await expect(page.getByRole("heading",{name:"Page views",exact:true})).toBeVisible();
  await select.selectOption("30d");
  await expect(panel.getByText(/No clicks recorded/)).toBeVisible();
  await page.evaluate(() => dispatchEvent(new PageTransitionEvent("pagehide")));
  await expect(panel).toHaveCount(0);
});

test("product places compare cities, group states, export only selected results and clear on hide", async ({page}) => {
  await intercept(page);
  const rows = [
    { country:"US", region:"Wyoming", city:"Casper", product:"connectionloop", clicks:5 },
    { country:"US", region:"Wyoming", city:"Casper", product:"routewage", clicks:3 },
    { country:"US", region:"Wyoming", city:"Green River", product:"routewage", clicks:2 },
    { country:"US", region:"Kentucky", city:"Green River", product:"doxiedrop", clicks:4 },
    { country:"?", region:"?", city:"?", product:"bai", clicks:1 },
  ];
  await page.route("**/api/admin/analytics/products/**", route => route.fulfill({json: {
    from: window.from, to: window.to, period: "7d", collectionEnabled: true,
    places: {limited:false, rows},
    rows: ["doxiedrop","routewage","connectionloop","bai"].map((product, i) => ({
      product, clicks: [4,5,5,1][i], capped: false, trend: [{ time: window.from, clicks:[4,5,5,1][i] }],
    })),
  }}));
  await page.goto("/admin/analytics/");
  const panel = page.getByRole("region", {name:"Product clicks by location"});
  await expect(panel.getByText("15 recorded clicks · 4 cities")).toBeVisible();
  await expect(panel.getByRole("rowheader", {name:"Unknown city, Unknown region, Unknown country"})).toBeVisible();
  for (const width of [1320,320]) {
    await page.setViewportSize({width,height:900});
    expect(await panel.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await panel.screenshot({path:"test-results/markets-" + width + ".png"});
  }
  await panel.getByText("By state or region", {exact:true}).click();
  await expect(panel.getByText("15 recorded clicks · 3 states and regions")).toBeVisible();
  await panel.getByLabel("State or region", {exact:true}).selectOption("Wyoming");
  await expect(panel.getByText("10 recorded clicks · 1 state or region")).toBeVisible();
  await panel.getByLabel("City", {exact:true}).selectOption("Casper");
  await expect(panel.getByText("8 recorded clicks · 1 state or region")).toBeVisible();
  await panel.getByText("By city", {exact:true}).click();
  await panel.getByLabel("Product", {exact:true}).selectOption("ConnectionLoop");
  await expect(panel.getByText("5 recorded clicks · 1 city")).toBeVisible();
  const download = page.waitForEvent("download");
  await panel.getByRole("button",{name:"Download product-locations CSV"}).click();
  const csv = await readFile(await (await download).path(), "utf8");
  expect(csv).toContain('"Casper, Wyoming, United States","5"');
  expect(csv).not.toMatch(/Kentucky|Green River|RouteWage|Unknown city/);
  await panel.getByLabel("State or region", {exact:true}).selectOption("Kentucky");
  await expect(panel.getByLabel("City",{exact:true})).toHaveValue("");
  await expect(panel.getByText("No recorded clicks match these filters.")).toBeVisible();
  await panel.getByText("Reset filters").click();
  await expect(panel.getByText("15 recorded clicks · 4 cities")).toBeVisible();
  await page.evaluate(() => dispatchEvent(new PageTransitionEvent("pagehide")));
  await expect(panel).toHaveCount(0);
});

test("filters combine within their sources, update totals, reset dependent cities and export the selection", async ({ page }) => {
  const rows = [
    { country: "US", region: "Wyoming", city: "Casper", pageViews: 5 },
    { country: "US", region: "Wyoming", city: "Cheyenne", pageViews: 3 },
    { country: "CA", region: "Ontario", city: "Toronto", pageViews: 2 },
  ];
  await intercept(page, { ...location, pageViews: 10, cityCount: 3, countryCount: 2, unknownCityViews: 0,
    places: { rows, limited: false }, cappedDays: [], breakdowns: {
      cities: {rows, limited:false}, regions: {rows:[], limited:false}, countries: {rows:[], limited:false},
    },
  }, { ...rum, pageViews: 140, visits: 120, trend: [25, 18, 29, 14, 32, 15, 7].map((pageViews, i) => ({
    time: new Date(Date.parse(window.from) + i * 86400000).toISOString(), pageViews, visits: pageViews - [1, 3, 5, 2, 4, 3, 2][i],
  })), technology: { limited: false, rows: [
    { device: "mobile", os: "iOS", browser: "Safari", pageViews: 70, visits: 60 },
    { device: "mobile", os: "Android", browser: "Chrome", pageViews: 20, visits: 15 },
    { device: "desktop", os: "Windows", browser: "Chrome", pageViews: 50, visits: 45 },
  ]}});
  await page.route("**/api/admin/analytics/products/**", route => route.fulfill({json: {
    from: window.from, to: window.to, period: "7d", collectionEnabled: true,
    places: {limited: false, rows: []},
    rows: ["doxiedrop","routewage","connectionloop","bai"].map((product, i) => ({
      product, clicks: 4 + i * 3, capped: false, trend: [{ time: window.from, clicks: 4 + i * 3 }],
    })),
  }}));
  await page.setViewportSize({width: 1360, height: 980});
  await page.goto("/admin/analytics/");
  const tech = page.getByRole("region", {name:"Devices & software"});
  const geo = page.getByRole("region", {name:"Approximate cities and regions"});
  await expect(tech.getByText(/140 page views/)).toBeVisible();
  await expect(geo.getByLabel("City", {exact:true})).toBeVisible();
  await page.screenshot({path:"test-results/overview.png"});
  await page.getByRole("button", {name:/Sep 16 UTC/}).click();
  await expect(page.getByText("Sep 16 UTC · 25 views · 24 visits", {exact:true})).toBeVisible();
  await tech.getByLabel("Device",{exact:true}).selectOption("mobile");
  await expect(tech.getByText(/90 page views/)).toBeVisible();
  await tech.getByLabel("Operating system",{exact:true}).selectOption("Android");
  await expect(tech.getByText(/20 page views · 15 visits/)).toBeVisible();
  await tech.getByLabel("Browser",{exact:true}).selectOption("Safari");
  await expect(tech.getByText(/No reported traffic matches/)).toBeVisible();
  await tech.getByText("Reset filters").click();
  await geo.getByLabel("State or region").selectOption("Wyoming");
  await expect(geo.getByText(/8 of 10 accepted/)).toBeVisible();
  const city = geo.getByLabel("City",{exact:true});
  await city.selectOption("Cheyenne");
  await expect(geo.getByText(/3 of 10 accepted/)).toBeVisible();
  const download = page.waitForEvent("download");
  await geo.getByRole("button", {name:"Download locations CSV"}).click();
  const csv = await readFile(await (await download).path(), "utf8");
  expect(csv).toContain('"Cheyenne","3"');
  expect(csv).not.toMatch(/Toronto|Casper/);
  await geo.getByLabel("Country",{exact:true}).selectOption("Canada");
  await expect(city).toHaveValue("");
  await expect(geo.getByText(/2 of 10 accepted/)).toBeVisible();
  await expect(tech.getByText(/140 page views/)).toBeVisible();
  await geo.getByText("Reset filters").click();
  await expect(geo.getByText(/All locations ·/)).toBeVisible();
  await page.setViewportSize({width: 375, height: 860});
  await page.evaluate(() => scrollTo(0,0));
  await page.screenshot({path:"test-results/overview-phone.png"});
});

test("locations are responsive, explicitly approximate, unknown-aware and honest about caps and launch coverage", async ({ page }) => {
  await intercept(page);
  await page.goto("/admin/analytics/");
  const panel = page.getByRole("region", { name: "Approximate cities and regions" });
  await expect(panel.getByRole("heading", { name: "Accepted location pageviews" })).toBeVisible();
  await expect(panel.getByText("Casper, Wyoming, United States", { exact: true })).toBeVisible();
  await expect(panel.getByText("Unknown city, Unknown region, Unknown country", { exact: true })).toBeVisible();
  await expect(panel.getByText(/Daily cap reached: 2026-09-22/)).toBeVisible();
  await expect(panel.getByText(/First accepted data:/)).toContainText("no historical backfill");
  await expect(panel.getByText(/This independent source/)).toContainText("not unique visitors");
  await expect(panel.getByText(/Top 20 only/)).toBeVisible();
  for (const width of [1440, 768, 375, 320]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await panel.screenshot({ path: "test-results/locations-mobile.png" });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await panel.screenshot({ path: "test-results/locations-desktop.png" });
  expect(await page.evaluate(() => ({ local: localStorage.length, session: sessionStorage.length }))).toEqual({ local: 0, session: 0 });
});

test("either service can fail without hiding the other report, and errors never become location zeros", async ({ page }) => {
  await intercept(page, { status: "unavailable" }, rum, 503);
  await page.goto("/admin/analytics/");
  await expect(page.getByRole("heading", { name: "Page views", exact: true })).toBeVisible();
  await expect(page.getByText("Location counts are unavailable. No counts were loaded.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Accepted location pageviews" })).toHaveCount(0);
  await page.unrouteAll();
  await intercept(page, location, { status: "unavailable" });
  await page.goto("/admin/analytics/");
  await expect(page.getByRole("heading", { name: "Analytics is unavailable", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Accepted location pageviews" })).toBeVisible();
});

test("location presets and refresh budgets are independent and hiding the page clears both reports", async ({ page }) => {
  await intercept(page);
  const requests: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/admin/analytics/")) requests.push(new URL(request.url()).pathname);
  });
  await page.goto("/admin/analytics/");
  await expect(page.getByRole("heading", { name: "Accepted location pageviews" })).toBeVisible();
  const select = page.getByRole("combobox", { name: "Locations date range (UTC)", exact: true });
  await select.focus();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(select).toHaveValue("30d");
  await expect(page.getByRole("heading", { name: "Accepted location pageviews" })).toBeVisible();
  expect(requests.filter((url) => url === "/api/admin/analytics/")).toHaveLength(1);
  expect(requests.filter((url) => url === "/api/admin/analytics/locations/")).toHaveLength(2);
  await page.evaluate(() => dispatchEvent(new PageTransitionEvent("pagehide")));
  await expect(page.getByRole("heading", { name: "Accepted location pageviews" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Page views", exact: true })).toHaveCount(0);
  await expect(page.getByText("Location counts cleared while this tab was away. Refresh to load again.")).toBeVisible();
});

test("disabled, unconfigured, auth, rate-limit and malformed reports do not show location totals", async ({ page }) => {
  for (const body of [{ status: "disabled" }, { status: "unconfigured" }, { status: "unauthorized" },
    { status: "forbidden" }, { status: "rate_limited" }, { status: "ready", pageViews: 0 },
    { ...location, pageViews: -1 }]) {
    await page.unrouteAll();
    await intercept(page, body);
    await page.goto("/admin/analytics/");
    await expect(page.getByText("Loading location counts...")).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Accepted location pageviews" })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Page views", exact: true })).toBeVisible();
  }
});

test("empty and collection-off coverage copy is distinct from service failure", async ({ page }) => {
  await intercept(page, {
    ...location, status: "empty", pageViews: 0, cityCount: 0, countryCount: 0, unknownCityViews: 0, acceptedHours: 0, collectionStart: null,
    collectionEnabled: false, cappedDays: [], places: { rows: [], limited: false }, breakdowns: {
      cities: { rows: [], limited: false }, regions: { rows: [], limited: false }, countries: { rows: [], limited: false },
    },
  });
  await page.goto("/admin/analytics/");
  await expect(page.getByText("Collection has not received any data yet.", { exact: false })).toBeVisible();
  await expect(page.getByText("No accepted location pageviews in this range.", { exact: false })).toBeVisible();
  await expect(page.getByText("Collection is currently switched off.", { exact: false })).toBeVisible();
  await expect(page.getByText("Location counts are unavailable. No counts were loaded.")).toHaveCount(0);
});
