import { fetchAPI, rangeQuery, withProject, type ReportRange } from "@/lib/api";

export interface Goal {
  id: string;
  name: string;
  event_name: string;
}

export interface GoalMetrics {
  event_count: number;
  converted_sessions: number;
  eligible_sessions: number;
  conversion_rate: number;
}

export interface GoalBreakdown extends GoalMetrics {
  label: string;
}

export interface GoalReport extends GoalMetrics {
  previous?: GoalMetrics;
  landing_pages: GoalBreakdown[];
  sources: GoalBreakdown[];
}

const goalsPath = "/v1/analytics/goals";

export function getGoals(projectID: string, signal: AbortSignal): Promise<Goal[]> {
  return fetchAPI(withProject(goalsPath, projectID), { cache: "no-store", signal });
}

export function createGoal(projectID: string, goal: Omit<Goal, "id">): Promise<Goal> {
  return fetchAPI(withProject(goalsPath, projectID), {
    method: "POST",
    body: JSON.stringify(goal),
  });
}

export function deleteGoal(projectID: string, goalID: string): Promise<void> {
  return fetchAPI(withProject(`${goalsPath}/${encodeURIComponent(goalID)}`, projectID), { method: "DELETE" });
}

export function getGoalReport(projectID: string, goalID: string, range: ReportRange, signal: AbortSignal): Promise<GoalReport> {
  const path = `${goalsPath}/${encodeURIComponent(goalID)}/report?${rangeQuery(range)}`;
  return fetchAPI(withProject(path, projectID), { cache: "no-store", signal });
}
