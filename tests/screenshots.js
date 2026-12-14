import "../server/env.js";
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
if (!process.env.DEMO_PASSWORD)
  throw Error("Set DEMO_PASSWORD in .env for the local demo account.");
const verifyOnly = process.argv.includes("--verify-only");
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
  });
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("http://localhost:5173");
  await page.getByLabel("Email").waitFor();
  if (!verifyOnly) await page.screenshot({ path: "screenshots/login.png" });
  await page.getByLabel("Email").fill("demo@sentinel.test");
  await page.getByLabel("Password").fill(process.env.DEMO_PASSWORD);
  await page.getByText("Sign in", { exact: true }).click();
  await page.getByText("Monitored endpoints").waitFor();
  await page.getByText("Live", { exact: true }).waitFor();
  async function snap(name) {
    await page.waitForTimeout(700);
    assert.ok(
      await page.evaluate(() => document.body.scrollWidth <= innerWidth),
      name + " horizontal overflow",
    );
    console.log(
      name,
      await page.evaluate(() => [document.body.scrollWidth, innerWidth]),
    );
    if (!verifyOnly)
      await page.screenshot({
        path: "screenshots/" + name + ".png",
        fullPage: true,
      });
  }
  await snap("dashboard");
  await page.getByRole("button", { name: "Uptime", exact: true }).click();
  assert.equal(
    await page.locator(".tabs [aria-pressed=true]").innerText(),
    "Uptime",
  );
  await page.getByLabel("Toggle sidebar").click();
  await page.getByLabel("Toggle sidebar").click();
  await page.getByTitle("View down endpoints").click();
  await page.getByLabel("Health status").waitFor();
  assert.equal(await page.getByLabel("Health status").inputValue(), "down");
  await page.getByLabel("Search endpoints").fill("nonexistent-api");
  await page.getByText("Clear filters").click();
  await page.getByLabel("Search endpoints").fill("billing");
  await page.getByText("Billing API", { exact: true }).first().click();
  await page.getByText("Check history").waitFor();
  await page.keyboard.press("Escape");
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  await page.getByLabel("Search endpoints").fill("");
  await page.getByLabel("Search endpoints").blur();
  await page.mouse.move(0, 0);
  await snap("endpoints");
  await page.getByRole("link", { name: "Dashboard" }).click();
  await page.getByText("Monitored endpoints").waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await snap("mobile");
  await page.getByRole("button", { name: "Navigation", exact: true }).click();
  await page.getByRole("link", { name: "Endpoints" }).click();
  await page.getByText("Add endpoint").click();
  await page.getByLabel("Endpoint URL").waitFor();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Navigation", exact: true }).click();
  await page.getByRole("link", { name: "Dashboard" }).click();
  await page.setViewportSize({ width: 820, height: 1024 });
  await snap("tablet");
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.getByRole("link", { name: "Analytics" }).click();
  await page.getByLabel("Period").selectOption("7");
  await page.getByText("Endpoint comparison").waitFor();
  await snap("analytics");
  await page.locator('nav a[href="/incidents"]').click();
  await page.getByText("Billing API unavailable").click();
  await page.getByText("Incident timeline").waitFor();
  await snap("incident");
  await page.goto("http://localhost:5173/pages");
  const href = await page.locator("a[target]").getAttribute("href");
  await page.route("**/api/dashboard/overview**", (route) =>
    route.fulfill({
      json: { items: [], active: 0, summary: {}, trend: [], events: [] },
    }),
  );
  await page.goto("http://localhost:5173");
  await page.getByText("Monitor your first endpoint").waitFor();
  await page.getByText("Add endpoint").click();
  await page.getByLabel("Endpoint URL").waitFor();
  await page.keyboard.press("Escape");
  await page.context().clearCookies();
  await page.goto("http://localhost:5173" + href);
  await page.getByText("Recent incidents").waitFor();
  await snap("public");
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
