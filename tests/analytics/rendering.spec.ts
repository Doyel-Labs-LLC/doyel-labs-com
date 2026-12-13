import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

const base = "http://127.0.0.1:3192";

const paths = [
  ...readFileSync("out/sitemap.xml", "utf8").matchAll(/<loc>https:\/\/doyel-labs\.com([^<]*)<\/loc>/g),
].map((match) => match[1]);

test.describe("public pages stay intact under the generated CSP", () => {
  for (const path of paths) {
    test(`${path} has no CSP violations, console errors, or broken images`, async ({ page }) => {
      const consoleErrors: string[] = [];
      const violations: string[] = [];
      page.on("console", (message) => {
        if (message.type() === "error") consoleErrors.push(message.text());
      });
      page.on("pageerror", (error) => consoleErrors.push(error.message));
      await page.addInitScript(() => {
        const record = (event: SecurityPolicyViolationEvent) => {
          (window as unknown as { __csp: string[] }).__csp.push(
            `${event.violatedDirective} blocked ${event.blockedURI || event.sample || "inline"}`,
          );
        };
        (window as unknown as { __csp: string[] }).__csp = [];
        document.addEventListener("securitypolicyviolation", record);
      });

      const response = await page.goto(`${base}${path}`, { waitUntil: "networkidle" });
      expect(response?.status(), path).toBe(200);
      expect(response?.headers()["content-security-policy"] ?? "").not.toContain("unsafe-inline");
      expect(response?.headers()["x-content-type-options"]).toBe("nosniff");
      expect(response?.headers()["x-frame-options"]).toBe("DENY");

      await page.evaluate(async () => {
        // Bring lazy images into the viewport before awaiting their decoders.
        for (const img of document.images) {
          if (img.loading === "lazy") {
            img.scrollIntoView({ block: "center" });
            await img.decode().catch(() => undefined);
          }
        }
        window.scrollTo(0, 0);
        await Promise.all([...document.images].map((img) => img.decode().catch(() => undefined)));
        await Promise.all(document.getAnimations().map((animation) => animation.finished.catch(() => undefined)));
        const height = document.documentElement.scrollHeight;
        for (let y = 0; y < height; y += window.innerHeight) window.scrollTo(0, y);
        window.scrollTo(0, 0);
      });

      const images = await page.evaluate(() =>
        [...document.images].map((img) => {
          let displayNone = false;
          let invisible = false;
          for (let node: Element | null = img; node; node = node.parentElement) {
            const style = getComputedStyle(node);
            if (style.display === "none") displayNone = true;
            if (style.visibility === "hidden" || Number(style.opacity) === 0) invisible = true;
          }
          return {
            src: img.currentSrc || img.getAttribute("src") || "",
            naturalWidth: img.naturalWidth,
            clientWidth: img.clientWidth,
            displayNone,
            invisible,
          };
        }),
      );
      // display:none is a responsive hide. opacity:0 is content a visitor cannot see.
      const broken = images.filter(
        (img) => !img.displayNone && (img.invisible || img.naturalWidth === 0 || img.clientWidth === 0),
      );
      expect(broken, `${path} broken or hidden images`).toEqual([]);

      const csp = await page.evaluate(() => (window as unknown as { __csp?: string[] }).__csp ?? []);
      violations.push(...csp);
      expect(violations, path).toEqual([]);
      expect(consoleErrors, path).toEqual([]);
    });
  }

  test("device motion settles, keeps links still and honors live preference changes", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto(base, { waitUntil: "networkidle" });
    const shot = page.locator(".prod-shot--routewage");
    const card = page.locator('#products a[href="https://routewage.com"]');
    const stage = shot.locator(".device-stage");
    await expect(card).toHaveClass(/waiting/);
    await shot.scrollIntoViewIfNeeded();
    await expect(card).toHaveClass(/arrived/);
    await expect(shot.locator(".device-display")).toHaveCSS("transform", "none");
    const before = await card.boundingBox();
    await shot.hover({ position: { x: 70, y: 70 } });
    await expect(shot).toHaveClass(/tracking/);
    await expect(stage).toHaveCSS("transform", /^matrix3d/);
    expect(await card.boundingBox()).toEqual(before);

    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(page.locator(".waiting, .arrived, .tracking")).toHaveCount(0);
    await expect(stage).toHaveCSS("transform", "none");
    await expect(page.locator(".studio-landscape")).toHaveCSS("animation-name", "none");
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await shot.hover({ position: { x: 120, y: 90 } });
    await expect(shot).toHaveClass(/tracking/);
    await page.mouse.move(0, 0);
    await expect(shot).not.toHaveClass(/tracking/);
    await expect(shot).not.toHaveAttribute("style", /--aim/);
  });

  test("touch visitors can scroll through the catalog without pointer effects", async ({ browser }) => {
    const page = await browser.newPage({ hasTouch: true, viewport: { width: 390, height: 844 } });
    try {
      await page.goto(base, { waitUntil: "networkidle" });
      const shot = page.locator(".prod-shot--bai");
      await shot.scrollIntoViewIfNeeded();
      await expect(page.locator('#products a[href="https://baidesk.app"]')).toHaveClass(/arrived/);
      await shot.hover();
      await expect(shot.locator(".device-stage")).toHaveCSS("transform", "none");
      await expect(page.locator(".tracking")).toHaveCount(0);
    } finally {
      await page.close();
    }
  });

  test("visitors can navigate services by keyboard and start a project inquiry", async ({ page }) => {
    await page.goto(base, { waitUntil: "networkidle" });
    const menu = page.locator("header summary");
    await menu.press("Enter");
    await page.keyboard.press("Tab");
    await expect(page.locator("header").getByRole("link", { name: "Custom software" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(menu).toBeFocused();
    await expect(page.locator("header details")).not.toHaveAttribute("open");
    await page.getByRole("link", { name: "From the Lab" }).first().click();
    await expect(page.locator("#updates h2")).toBeInViewport();
    const trigger = page.getByRole("button", { name: "Discuss a project" });
    await trigger.click();
    await expect(page.getByRole("combobox")).toHaveValue("idea");
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
  });

  test("mobile visitors can browse products and ask a product question", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(base + "/about/", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Open menu" }).click();
    const drawer = page.getByRole("navigation", { name: "Menu" });
    await drawer.getByText("Services", { exact: true }).click();
    await expect(drawer.getByRole("link", { name: "Business websites" })).toBeVisible();
    await drawer.getByText("Products").click();
    await expect(page).toHaveURL(base + "/#products");
    await expect(page.locator("#products h2")).toBeInViewport();
    await page.locator("footer").getByRole("link", { name: "Contact", exact: true }).click();
    const topic = page.getByRole("combobox");
    await expect(topic).toHaveValue("general");
    for (const label of ["Doxie Drop", "RouteWage", "ConnectionLoop", "BAI Desk"]) {
      await topic.selectOption({ label });
      await expect(page.locator("textarea")).toHaveAttribute("placeholder", `What would you like to ask about ${label}?`);
    }
    await topic.selectOption("custom");
    await expect(topic).toHaveValue("custom");
    await page.locator("footer").getByRole("link", { name: "How we work" }).click();
    await expect(page).toHaveURL(base + "/how-we-work/");
  });

  test("home content is visible without JavaScript and with reduced motion", async ({ browser }) => {
    for (const options of [{ javaScriptEnabled: false }, { reducedMotion: "reduce" as const }]) {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...options });
      const page = await context.newPage();
      await page.goto(`${base}/`, { waitUntil: "domcontentloaded" });
      await expect(page.getByRole("heading", { name: /Software for work & play/ })).toBeVisible();
      await expect(page.getByRole("heading", { name: "Our products" })).toBeVisible();
      await expect(page.getByRole("heading", { name: /Work with Doyel Labs/ })).toBeVisible();
      for (const host of ["doxiedrop.app", "routewage.com", "connectionloop.app", "baidesk.app"]) {
        await expect(page.locator(`#products a[href="https://${host}"]`)).toBeVisible();
        await expect(page.locator(`#updates a[href^="https://${host}/"]`)).toBeVisible();
      }
      await context.close();
    }
  });
});
