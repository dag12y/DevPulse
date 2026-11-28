// Exercise a running local stack and leave a labeled sample project for inspection.
import { chromium, expect } from "@playwright/test";
import { createServer } from "node:http";
import { once } from "node:events";

const { DEMO_EMAIL, DEMO_PASSWORD, PLAYWRIGHT_CHROMIUM_EXECUTABLE } = process.env;
if (!DEMO_EMAIL || !DEMO_PASSWORD) throw new Error("Set DEMO_EMAIL and DEMO_PASSWORD to a verified local workspace account.");
const dashboard = "http://localhost:3000";
const browser = await chromium.launch({ executablePath: PLAYWRIGHT_CHROMIUM_EXECUTABLE });
let site;
try {
  const page = await browser.newPage();
  await page.goto(dashboard + "/login?next=/projects");
  await page.getByLabel("Email", { exact: true }).fill(DEMO_EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(DEMO_PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.getByRole("button", { name: "New project" }).click();
  await page.getByLabel("Name", { exact: true }).fill("Sample storefront · " + new Date().toISOString().slice(0, 16));
  await page.getByRole("button", { name: "Create project" }).click();
  const snippet = page.locator("pre").first();
  await expect(snippet).toContainText(/data-project="dp_(?!YOUR_TRACKING_ID)[^"]+"/);
  const html = await snippet.innerText();
  site = createServer((_req, res) => {
    res.writeHead(200, { "Content-Type": "text/html" });
    res.end("<!doctype html><title>Sample storefront</title>" + html);
  });
  site.listen(0, "127.0.0.1");
  await once(site, "listening");
  const origin = "http://127.0.0.1:" + site.address().port;
  // Model human visits. The ingestion service deliberately excludes headless agents.
  for (const paths of [["/", "/pricing", "/signup"], ["/", "/pricing"], ["/docs"]]) {
    const visitor = await browser.newPage({ userAgent: "Mozilla/5.0 Chrome/130.0.0.0 Safari/537.36" });
    for (const path of paths) {
      const accepted = visitor.waitForResponse(r => r.url().endsWith("/v1/analytics/events") && r.request().method() === "POST" && r.ok());
      await visitor.goto(origin + path);
      await accepted;
    }
    await visitor.close();
  }
  await page.reload();
  await page.getByRole("link", { name: "View your first report" }).click();
  await expect(page.locator("dl > div").filter({ has: page.getByText("Page views", { exact: true }) }).locator("dd").first()).toHaveText("6");
  console.log("Verified six page views in the sample report:", page.url());
} finally {
  await browser.close();
  site?.close();
}
