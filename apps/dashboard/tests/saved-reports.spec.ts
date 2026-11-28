import { expect, test, type Page } from "@playwright/test";

const workspace = { workspace_id: "reports-workspace", workspace_name: "Reporting" };
const project = {
  id: "reports-project",
  workspace_id: workspace.workspace_id,
  tracking_id: "dp_reports",
  name: "Example site",
  enabled: true,
  allowed_domains: ["example.com"],
  timezone: "UTC",
  retention_days: 90,
};
const alternateProject = {
  ...project,
  id: "other-reports-project",
  tracking_id: "dp_other_reports",
  name: "Another site",
};
const savedReportID = "a1f0db8b-347d-4e0f-9bcb-9a1b779ec43f";
const reportParams = {
  project: project.tracking_id,
  days: "7",
  campaign: "Email launch",
  country: "ET",
  device: "mobile",
};
const reportHref = `/countries?${new URLSearchParams(reportParams)}`;

type SavedReport = { id: string; name: string; href: string };

async function mockWorkspace(page: Page, role: "owner" | "viewer") {
  await page.route("**/api/v1/auth/me", (route) => route.fulfill({
    json: {
      user: { id: "reports-user", email: "analyst@example.com", totp_enabled: false },
      workspaces: [{ ...workspace, role }],
    },
  }));
  await page.route("**/api/v1/analytics/projects", (route) => route.fulfill({ json: [project, alternateProject] }));
  await page.route("**/api/v1/analytics/countries?*", (route) => {
    const params = new URL(route.request().url()).searchParams;
    const restored = params.get("project_id") === project.tracking_id &&
      params.get("days") === reportParams.days && params.get("campaign") === reportParams.campaign &&
      params.get("country") === reportParams.country && params.get("device") === reportParams.device;
    return route.fulfill({
      json: restored ? [{ country: "ET", page_views: 17, visitors: 9, percentage: 100 }] : [],
    });
  });
}

async function mockSavedReports(page: Page, reports: SavedReport[]) {
  await page.route(/\/api\/v1\/analytics\/saved-reports(?:\/[^/?]+)?\?/, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const projectID = url.searchParams.get("project_id");
    expect((await request.allHeaders())["x-workspace-id"]).toBe(workspace.workspace_id);
    if (projectID === alternateProject.tracking_id) {
      expect(request.method()).toBe("GET");
      return route.fulfill({ json: [] });
    }
    expect(projectID).toBe(project.tracking_id);

    switch (request.method()) {
      case "GET":
        return route.fulfill({ json: reports });
      case "POST": {
        const input = request.postDataJSON();
        expect(input.name).toBe("Email traffic in Ethiopia");
        const href = new URL(input.href, "https://dashboard.example");
        expect(href.origin).toBe("https://dashboard.example");
        expect(href.pathname).toBe("/countries");
        expect(Object.fromEntries(href.searchParams)).toEqual(reportParams);
        const report = { id: savedReportID, name: input.name, href: input.href };
        reports.push(report);
        return route.fulfill({ status: 201, json: report });
      }
      case "PUT": {
        expect(url.pathname).toBe(`/api/v1/analytics/saved-reports/${savedReportID}`);
        const input = request.postDataJSON();
        expect(input).toEqual({ name: "Ethiopia mobile campaign", href: reports[0].href });
        reports[0] = { ...reports[0], name: input.name };
        return route.fulfill({ json: reports[0] });
      }
      case "DELETE":
        expect(url.pathname).toBe(`/api/v1/analytics/saved-reports/${savedReportID}`);
        reports.length = 0;
        return route.fulfill({ status: 204 });
      default:
        return route.fulfill({ status: 405 });
    }
  });
}

test.beforeEach(async ({ context, baseURL }) => {
  await context.addCookies([{ name: "dp_session", value: "smoke", url: baseURL!, httpOnly: true }]);
});

test("an owner saves, reopens, renames, and deletes a filtered report", async ({ page }) => {
  await mockWorkspace(page, "owner");
  await mockSavedReports(page, []);

  await page.goto("/countries?days=7");
  await page.getByLabel("Campaign").fill(reportParams.campaign);
  await page.getByRole("combobox", { name: "Country", exact: true }).selectOption(reportParams.country);
  await page.getByRole("combobox", { name: "Device", exact: true }).selectOption(reportParams.device);
  await page.getByRole("button", { name: "Apply filters" }).click();
  await expect(page.getByRole("cell", { name: "17", exact: true })).toBeVisible();

  await page.getByRole("link", { name: "Save report", exact: true }).click();
  await page.getByLabel("Report name").fill("Email traffic in Ethiopia");
  await page.getByRole("button", { name: "Save report", exact: true }).click();
  const savedLink = page.getByRole("link", { name: "Email traffic in Ethiopia", exact: true });
  await expect(savedLink).toBeVisible();
  const savedRow = page.getByRole("listitem").filter({ has: savedLink });
  await expect(savedRow).toContainText("Last 7 days");
  await expect(savedRow).toContainText("Campaign: Email launch");

  const search = page.getByRole("searchbox", { name: "Search saved reports" });
  await search.fill("no matching report");
  await expect(page.getByText("No saved reports match your filters.")).toBeVisible();
  await search.fill("email launch");
  await expect(savedLink).toBeVisible();
  await page.getByRole("combobox", { name: "Report type" }).selectOption({ label: "Traffic" });
  await expect(savedLink).toHaveCount(0);
  await page.getByRole("button", { name: "Clear filters", exact: true }).click();
  await expect(savedLink).toBeVisible();

  await page.goto("/saved-reports?days=30");
  await savedLink.click();
  await expect(page.getByRole("cell", { name: "17", exact: true })).toBeVisible();
  await expect(page.getByLabel("Campaign")).toHaveValue(reportParams.campaign);

  await page.getByRole("link", { name: "Saved reports", exact: true }).click();
  await expect(savedLink).toBeVisible();
  const projectSelect = page.getByRole("combobox", { name: "Select analytics project" });
  await projectSelect.selectOption(alternateProject.tracking_id);
  await expect(page.getByText("No saved reports", { exact: false })).toBeVisible();
  await expect(savedLink).toHaveCount(0);
  await projectSelect.selectOption(project.tracking_id);
  await expect(savedLink).toBeVisible();

  await page.getByRole("button", { name: "Rename", exact: true }).click();
  await page.getByLabel("New report name", { exact: true }).fill("Ethiopia mobile campaign");
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  const renamedLink = page.getByRole("link", { name: "Ethiopia mobile campaign", exact: true });
  await expect(renamedLink).toBeVisible();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await page.getByRole("button", { name: "Delete report", exact: true }).click();
  await expect(renamedLink).toHaveCount(0);
  await page.reload();
  await expect(page.getByText("No saved reports", { exact: false })).toBeVisible();
});

test("a viewer can open a shared report and has no editing controls", async ({ page }) => {
  await mockWorkspace(page, "viewer");
  await mockSavedReports(page, [{ id: savedReportID, name: "Team campaign report", href: reportHref }]);

  await page.goto("/saved-reports?days=30");
  const savedLink = page.getByRole("link", { name: "Team campaign report", exact: true });
  await expect(savedLink).toBeVisible();
  await expect(page.getByRole("button", { name: "Rename", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Delete", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Save report", exact: true })).toHaveCount(0);
  await savedLink.click();
  await expect(page.getByRole("cell", { name: "17", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Save report", exact: true })).toHaveCount(0);
});
