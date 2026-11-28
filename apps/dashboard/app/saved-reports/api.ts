import { fetchAPI } from "@/lib/api";

export interface ReportDefinition {
  name: string;
  href: string;
}

export interface SavedReport extends ReportDefinition {
  id: string;
}

function reportPath(projectId: string, reportId?: string) {
  const suffix = reportId ? `/${encodeURIComponent(reportId)}` : "";
  return `/v1/analytics/saved-reports${suffix}?${new URLSearchParams({ project_id: projectId })}`;
}

export function listReports(projectId: string, signal: AbortSignal): Promise<SavedReport[]> {
  return fetchAPI(reportPath(projectId), { signal });
}

export function saveReport(projectId: string, definition: ReportDefinition, reportId?: string): Promise<SavedReport> {
  return fetchAPI(reportPath(projectId, reportId), {
    method: reportId ? "PUT" : "POST",
    body: JSON.stringify(definition),
  });
}

export function deleteReport(projectId: string, reportId: string): Promise<void> {
  return fetchAPI(reportPath(projectId, reportId), { method: "DELETE" });
}
