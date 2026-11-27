import { expect, test, type Page } from "@playwright/test";
import { createServer } from "node:http";

const user = { id: "smoke-user", email: "owner@example.com", totp_enabled: true };
const workspace = { workspace_id: "smoke-workspace", workspace_name: "Smoke", role: "owner" };
const session = { user, workspaces: [workspace] };
const project = {
  id: "smoke-project",
  workspace_id: workspace.workspace_id,
  tracking_id: "dp_smoke",
  name: "Example site",
  enabled: true,
  allowed_domains: ["example.com"],
  timezone: "UTC",
  retention_days: 90,
};

test.beforeEach(async ({ page }) => {
  await page.route("**/api/v1/auth/oauth/providers", (route) => route.fulfill({ json: { github: false, google: false } }));
});

async function fillCredentials(page: Page) {
  await page.getByLabel("Email", { exact: true }).fill(user.email);
  await page.getByLabel("Password", { exact: true }).fill("test-password-only");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

async function mockSession(page: Page) {
  await page.route("**/api/v1/auth/me", async (route) => {
    const signedIn = (await route.request().allHeaders()).cookie?.includes("dp_session=");
    return route.fulfill(signedIn ? { json: session } : { status: 401, json: { error: "authentication required" } });
  });
}

test("password sign-in prompts for an authenticator code", async ({ page }) => {
  await mockSession(page);
  await page.route("**/api/v1/analytics/projects", (route) => route.fulfill({ json: [] }));
  await page.route("**/api/v1/auth/login", async (route) => {
    const body = route.request().postDataJSON();
    expect(body.email).toBe(user.email);
    if (!body.totp_code) {
      await route.fulfill({ status: 401, json: { error: "two-factor code required" } });
      return;
    }
    expect(body.totp_code).toBe("123456");
    await route.fulfill({
      json: session,
      headers: { "Set-Cookie": "dp_session=smoke; Path=/; HttpOnly; SameSite=Lax" },
    });
  });

  await page.goto("/login?next=/projects");
  await fillCredentials(page);
  await page.getByLabel("Authentication code").fill("123456");
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await expect(page).toHaveURL(/\/projects(?:\?|$)/);
  await expect(page.getByRole("heading", { name: "Projects", exact: true })).toBeVisible();
});

test("an unverified account can resend its email", async ({ page }) => {
  await mockSession(page);
  await page.route("**/api/v1/auth/login", (route) =>
    route.fulfill({ status: 403, json: { error: "email address not verified" } }));
  await page.route("**/api/v1/auth/resend-verification", (route) => {
    expect(route.request().postDataJSON()).toEqual({ email: user.email });
    return route.fulfill({ status: 202, json: { status: "accepted" } });
  });

  await page.goto("/login");
  await fillCredentials(page);
  await page.getByRole("button", { name: "Resend verification email" }).click();
  await expect(page.getByText("Verification email sent.", { exact: false })).toBeVisible();
});

test("OAuth sign-in retries an incorrect authenticator code", async ({ page }) => {
  await mockSession(page);
  await page.route("**/api/v1/analytics/projects", (route) => route.fulfill({ json: [] }));
  await page.route("**/api/v1/auth/oauth/two-factor", (route) => {
    if (route.request().postDataJSON().code !== "123456") {
      return route.fulfill({ status: 401, json: { error: "invalid two-factor code" } });
    }
    return route.fulfill({
      status: 204,
      headers: { "Set-Cookie": "dp_session=smoke; Path=/; HttpOnly; SameSite=Lax" },
    });
  });

  await page.goto("/login?oauth_2fa=1&next=/projects");
  const code = page.getByLabel("Authentication code");
  const submit = page.getByRole("button", { name: "Verify and sign in" });
  await code.fill("654321");
  await submit.click();
  await expect(page.getByText("That code is incorrect or has expired.", { exact: false })).toBeVisible();
  await code.fill("123456");
  await submit.click();
  await expect(page).toHaveURL(/\/projects(?:\?|$)/);
  await expect(page.getByRole("heading", { name: "Projects", exact: true })).toBeVisible();
});

test("the dashboard proxy accepts a same-origin challenge and forwards its cookie", async ({ request, baseURL }) => {
  const sent = { body: "", cookie: "", calls: 0 };
  const upstream = createServer(async (req, response) => {
    sent.calls++;
    sent.cookie = req.headers.cookie ?? "";
    for await (const chunk of req) sent.body += chunk.toString();
    response.writeHead(204, { "Set-Cookie": "dp_session=smoke; Path=/; HttpOnly" });
    response.end();
  });
  await new Promise<void>((resolve, reject) => {
    upstream.once("error", reject);
    upstream.listen(3311, "127.0.0.1", resolve);
  });
  try {
    const endpoint = "/api/v1/auth/oauth/two-factor";
    const cookie = "dp_oauth_2fa=pending; unrelated=private";
    const rejected = await request.post(endpoint, {
      data: { code: "123456" },
      headers: { Origin: "https://other.example", Cookie: cookie },
    });
    expect(rejected.status()).toBe(403);
    expect(sent.calls).toBe(0);

    const accepted = await request.post(endpoint, {
      data: { code: "123456" },
      headers: { Origin: baseURL!, Cookie: cookie },
    });
    expect(accepted.status()).toBe(204);
    expect(sent.cookie).toBe("dp_oauth_2fa=pending");
    expect(JSON.parse(sent.body)).toEqual({ code: "123456" });
    expect(accepted.headers()["set-cookie"]).toContain("dp_session=smoke");
  } finally {
    await new Promise<void>((resolve) => upstream.close(() => resolve()));
  }
});

test("create a project and confirm its tracker receives a page view", async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: "dp_session", value: "smoke", url: baseURL!, httpOnly: true }]);
  await mockSession(page);
  let created = false;
  let hasPageViews = false;
  let lastCustomEventAt: string | null = null;
  await page.route("**/api/v1/analytics/projects", (route) => {
    if (route.request().method() === "POST") {
      expect(route.request().postDataJSON().name).toBe(project.name);
      created = true;
      return route.fulfill({ status: 201, json: project });
    }
    return route.fulfill({ json: created ? [project] : [] });
  });
  await page.route("**/api/v1/analytics/tracking-status?*", (route) => {
    expect(new URL(route.request().url()).searchParams.get("project_id")).toBe(project.tracking_id);
    return route.fulfill({
      json: {
        has_page_views: hasPageViews,
        enabled: true,
        last_page_view_at: hasPageViews ? "2026-09-17T11:30:00Z" : null,
        last_custom_event_at: lastCustomEventAt,
      },
    });
  });

  await page.goto("/projects");
  await page.getByRole("button", { name: "New project" }).click();
  await page.getByLabel("Name", { exact: true }).fill(project.name);
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page.getByRole("heading", { name: project.name })).toBeVisible();
  await expect(page.getByRole("button", { name: "Selected", exact: true })).toBeDisabled();
  await page.getByRole("main").getByRole("link", { name: "Install", exact: true }).click();
  const diagnostics = page.getByRole("status", { name: "Tracking diagnostics" });
  await expect(diagnostics).toContainText("Waiting for a page view");
  hasPageViews = true;
  await expect(diagnostics).toContainText("Page view received", { timeout: 10_000 });

  lastCustomEventAt = "2026-09-17T11:30:01Z";
  await page.getByRole("button", { name: "Test custom event" }).click();
  await expect(diagnostics).toContainText("Waiting for a new custom event");
  await expect(page.locator("time").last()).toHaveAttribute("datetime", lastCustomEventAt);

  lastCustomEventAt = "2026-09-17T11:30:02Z";
  await expect(diagnostics).toContainText("Custom event received", { timeout: 10_000 });
  await expect(page.locator("time").last()).toHaveAttribute("datetime", lastCustomEventAt);
  const eventName = page.getByRole("textbox", { name: "Event name" });
  await eventName.fill("Signup!");
  await expect(page.getByRole("button", { name: "Copy event call" })).toBeDisabled();
  await eventName.fill("contact_completed");
  await expect(page.getByText('window.devpulse.track("contact_completed");', { exact: true })).toBeVisible();
});

test("a copied report link restores its filters", async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: "dp_session", value: "smoke", url: baseURL!, httpOnly: true }]);
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await mockSession(page);
  await page.route("**/api/v1/analytics/projects", (route) => route.fulfill({ json: [project] }));
  await page.route("**/api/v1/analytics/countries?*", async (route) => {
    const params = new URL(route.request().url()).searchParams;
    const filtered = params.get("campaign") === "Email launch" && params.get("country") === "ET" &&
      params.get("device") === "mobile" && params.get("days") === "7" && params.get("project_id") === project.tracking_id;
    await route.fulfill({ json: filtered ? [{ country: "ET", page_views: 17, visitors: 9, percentage: 100 }] : [] });
  });

  await page.goto("/countries?days=7");
  await page.getByLabel("Campaign").fill("Email launch");
  await page.getByRole("combobox", { name: "Country", exact: true }).selectOption("ET");
  await page.getByRole("combobox", { name: "Device", exact: true }).selectOption("mobile");
  await page.getByRole("button", { name: "Apply filters" }).click();
  await expect(page.getByRole("cell", { name: "17", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Copy report link" }).click();
  await expect(page.getByText("Link copied", { exact: true })).toBeVisible();
  const link = await page.evaluate(() => navigator.clipboard.readText());

  await page.goto(link);
  await expect(page.getByRole("cell", { name: "17", exact: true })).toBeVisible();
  await expect(page.getByLabel("Campaign")).toHaveValue("Email launch");
  await expect(page.getByRole("combobox", { name: "Country", exact: true })).toHaveValue("ET");
  await expect(page.getByRole("combobox", { name: "Device", exact: true })).toHaveValue("mobile");
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(page.getByRole("cell", { name: "17", exact: true })).toHaveCount(0);
  await expect(page.getByLabel("Campaign")).toHaveValue("");
});

test("a copied funnel link restores the saved funnel and date range", async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: "dp_session", value: "smoke", url: baseURL!, httpOnly: true }]);
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await mockSession(page);
  await page.route("**/api/v1/analytics/projects", (route) => route.fulfill({ json: [project] }));
  const funnels = [
    { id: "newsletter", name: "Newsletter", steps: [] },
    { id: "registration", name: "Registration", steps: [] },
  ];
  await page.route("**/api/v1/analytics/funnels?*", (route) => route.fulfill({ json: funnels }));
  await page.route("**/api/v1/analytics/funnels/*/report?*", (route) => {
    const funnel = funnels.find((item) => route.request().url().includes(`/${item.id}/report`));
    return route.fulfill({ json: { funnel, started_sessions: 0, completed_sessions: 0, conversion_rate: 0, steps: [] } });
  });

  await page.goto("/funnels?funnel=registration&days=7");
  await expect(page.getByLabel("Saved funnel")).toHaveValue("registration");
  await expect(page.getByLabel("Select date range")).toHaveValue("7");
  await page.getByRole("button", { name: "Copy report link" }).click();
  await expect(page.getByText("Link copied", { exact: true })).toBeVisible();
  const link = await page.evaluate(() => navigator.clipboard.readText());

  await page.goto("/funnels?funnel=missing");
  await expect(page.getByLabel("Saved funnel")).toHaveValue("newsletter");
  await page.goto(link);
  await expect(page.getByLabel("Saved funnel")).toHaveValue("registration");
  await expect(page.getByLabel("Select date range")).toHaveValue("7");
});
