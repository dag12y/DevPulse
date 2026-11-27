import { fetchAPI, rangeQuery, type ReportRange } from "@/lib/api";

export type FunnelStepType = "page_view" | "custom_event";

export interface FunnelStep {
  type: FunnelStepType;
  value: string;
}

export interface FunnelDefinition {
  name: string;
  steps: FunnelStep[];
}

export interface Funnel extends FunnelDefinition {
  id: string;
}

export interface FunnelStepResult extends FunnelStep {
  sessions: number;
  percent_of_started: number;
  dropoff: number;
  dropoff_rate: number;
}

export interface FunnelReport {
  funnel: Funnel;
  started_sessions: number;
  completed_sessions: number;
  conversion_rate: number;
  steps: FunnelStepResult[];
}

const funnelsPath = "/v1/analytics/funnels";

function projectQuery(projectId: string) {
  return `project_id=${encodeURIComponent(projectId)}`;
}

export function listFunnels(projectId: string, signal: AbortSignal): Promise<Funnel[]> {
  return fetchAPI(`${funnelsPath}?${projectQuery(projectId)}`, { signal });
}

export function saveFunnel(projectId: string, definition: FunnelDefinition, id?: string): Promise<Funnel> {
  const path = id ? `${funnelsPath}/${encodeURIComponent(id)}` : funnelsPath;
  return fetchAPI(`${path}?${projectQuery(projectId)}`, {
    method: id ? "PUT" : "POST",
    body: JSON.stringify(definition),
  });
}

export function deleteFunnel(projectId: string, id: string): Promise<void> {
  return fetchAPI(`${funnelsPath}/${encodeURIComponent(id)}?${projectQuery(projectId)}`, { method: "DELETE" });
}

export function getFunnelReport(projectId: string, id: string, range: ReportRange, signal: AbortSignal): Promise<FunnelReport> {
  return fetchAPI(`${funnelsPath}/${encodeURIComponent(id)}/report?${projectQuery(projectId)}&${rangeQuery(range)}`, { signal });
}
