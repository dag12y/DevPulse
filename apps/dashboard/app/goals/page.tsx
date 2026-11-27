"use client";

import { useEffect, useState, type FormEvent } from "react";
import ReportHeader from "@/components/ReportHeader";
import ReportTable, { type ReportColumn } from "@/components/ReportTable";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import TextField from "@/components/ui/TextField";
import { useAuth } from "@/lib/auth-context";
import type { ReportRange } from "@/lib/api";
import { createGoal, deleteGoal, getGoalReport, getGoals, type Goal, type GoalBreakdown, type GoalReport } from "@/lib/goals-api";
import { useProject } from "@/lib/project-context";

const fieldClass = "rounded-lg border border-border bg-input px-3 py-2 text-sm text-foreground";

export default function GoalsPage() {
  const { selectedTrackingId, range, loading } = useProject();
  const { selectedMembership, usingEnvKey, selectedWorkspaceID } = useAuth();
  const canWrite = usingEnvKey || selectedMembership?.role === "owner" || selectedMembership?.role === "admin";
  const projectKey = `${selectedWorkspaceID ?? ""}:${selectedTrackingId}`;
  return (
    <div className="page-content space-y-7">
      {selectedTrackingId && !loading ? (
        <ProjectGoals key={projectKey} projectID={selectedTrackingId} range={range} canWrite={canWrite} />
      ) : (
        <ReportHeader title="Goals" />
      )}
    </div>
  );
}

function ProjectGoals({ projectID, range, canWrite }: { projectID: string; range: ReportRange; canWrite: boolean }) {
  const [goals, setGoals] = useState<Goal[] | null>(null);
  const [listError, setListError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [choice, setChoice] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    getGoals(projectID, controller.signal)
      .then((next) => {
        if (!controller.signal.aborted) {
          setGoals(next);
          const goalID = new URLSearchParams(window.location.search).get("goal");
          if (goalID && next.some((goal) => goal.id === goalID)) setChoice(goalID);
        }
      })
      .catch((error: Error) => {
        if (!controller.signal.aborted) setListError(error.message);
      });
    return () => controller.abort();
  }, [projectID, attempt]);

  const selected = goals?.find((goal) => goal.id === choice) ?? goals?.[0];

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setSaving(true);
    setActionError("");
    try {
      const goal = await createGoal(projectID, {
        name: String(fields.get("name") ?? "").trim(),
        event_name: String(fields.get("event_name") ?? "").trim(),
      });
      setGoals((current) => [...(current ?? []), goal].sort((a, b) => a.name.localeCompare(b.name)));
      setChoice(goal.id);
      setShowCreate(false);
      setConfirmDelete(false);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Couldn’t create the goal.");
    } finally {
      setSaving(false);
    }
  }

  async function remove(goal: Goal) {
    setSaving(true);
    setActionError("");
    try {
      await deleteGoal(projectID, goal.id);
      setGoals((current) => current?.filter((item) => item.id !== goal.id) ?? []);
      setConfirmDelete(false);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Couldn’t delete the goal.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <ReportHeader title="Goals" linkParams={selected ? { goal: selected.id } : undefined} />
      {listError ? (
        <Card role="alert" className="space-y-3">
          <p>{listError}</p>
          <Button type="button" fullWidth={false} variant="outline" onClick={() => { setListError(""); setAttempt((count) => count + 1); }}>
            Retry
          </Button>
        </Card>
      ) : !goals ? (
        <p role="status" className="text-sm text-muted-foreground">Loading goals…</p>
      ) : (
        <>
          {selected && (
            <div className="flex flex-wrap items-end justify-between gap-3">
              <label className="grid gap-1.5 text-sm font-medium">
                Goal
                <select
                  className={fieldClass}
                  value={selected.id}
                  disabled={saving}
                  onChange={(event) => { setChoice(event.target.value); setConfirmDelete(false); setActionError(""); }}
                >
                  {goals.map((goal) => <option key={goal.id} value={goal.id}>{goal.name}</option>)}
                </select>
              </label>
              {canWrite && (
                <div className="flex flex-wrap gap-2">
                  <Button type="button" fullWidth={false} disabled={saving} onClick={() => { setShowCreate((open) => !open); setConfirmDelete(false); setActionError(""); }}>
                    {showCreate ? "Close form" : "New goal"}
                  </Button>
                  <Button type="button" fullWidth={false} disabled={saving} variant="outline" onClick={() => { setConfirmDelete(true); setShowCreate(false); setActionError(""); }}>
                    Delete goal
                  </Button>
                </div>
              )}
            </div>
          )}
          {!selected && !canWrite && (
            <Card><p>No goals yet. A workspace owner or admin can create one.</p></Card>
          )}
          {canWrite && (showCreate || !selected) && (
            <Card>
              <form className="space-y-4" onSubmit={save}>
                <h2 className="section-heading">Create a goal</h2>
                <div className="grid gap-3 sm:grid-cols-2">
                  <TextField name="name" label="Goal name" placeholder="Successful signup" maxLength={100} required disabled={saving} />
                  <TextField
                    name="event_name" label="Event name" placeholder="signup_completed"
                    hint="Use the name your website sends to DevPulse."
                    pattern="[a-z][a-z0-9_]{0,63}" maxLength={64} required disabled={saving}
                  />
                </div>
                <Button loading={saving} fullWidth={false}>Create goal</Button>
              </form>
            </Card>
          )}
          {confirmDelete && selected && canWrite && (
            <Card className="space-y-3">
              <p>Delete <strong>{selected.name}</strong>? Recorded events are kept.</p>
              <div className="flex gap-2">
                <Button type="button" fullWidth={false} variant="danger" loading={saving} onClick={() => void remove(selected)}>Delete goal</Button>
                <Button type="button" fullWidth={false} variant="outline" disabled={saving} onClick={() => { setConfirmDelete(false); setActionError(""); }}>Cancel</Button>
              </div>
            </Card>
          )}
          {actionError && <p role="alert" className="text-sm text-destructive">{actionError}</p>}
          {selected && (
            <GoalOverview key={`${selected.id}:${range.days}:${range.start_date}:${range.end_date}`} projectID={projectID} goal={selected} range={range} />
          )}
        </>
      )}
    </>
  );
}

function GoalOverview({ projectID, goal, range }: { projectID: string; goal: Goal; range: ReportRange }) {
  const [report, setReport] = useState<GoalReport | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    getGoalReport(projectID, goal.id, range, controller.signal)
      .then((next) => { if (!controller.signal.aborted) setReport(next); })
      .catch((failure: Error) => { if (!controller.signal.aborted) setError(failure.message); });
    return () => controller.abort();
  }, [projectID, goal.id, range, attempt]);

  if (error) {
    return (
      <Card role="alert" className="space-y-3">
        <p>{error}</p>
        <Button type="button" fullWidth={false} variant="outline" onClick={() => { setError(""); setAttempt((count) => count + 1); }}>Retry report</Button>
      </Card>
    );
  }
  if (!report) return <p role="status" className="text-sm text-muted-foreground">Loading goal report…</p>;

  const previous = report.previous;
  const change = previous?.eligible_sessions && report.eligible_sessions
    ? new Intl.NumberFormat(undefined, { maximumFractionDigits: 1, signDisplay: "exceptZero" })
      .format(report.conversion_rate - previous.conversion_rate)
    : null;

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <Card>
          <h2 className="text-sm text-muted-foreground">Events</h2>
          <p className="mt-1 text-2xl font-bold">{report.event_count.toLocaleString()}</p>
        </Card>
        <Card>
          <h2 className="text-sm text-muted-foreground">Converted sessions</h2>
          <p className="mt-1 text-2xl font-bold">{report.converted_sessions.toLocaleString()}</p>
        </Card>
        <Card>
          <h2 className="text-sm text-muted-foreground">Conversion rate</h2>
          <p className="mt-1 text-2xl font-bold">{report.eligible_sessions ? percent(report.conversion_rate) : "—"}</p>
          <p className="text-xs text-muted-foreground">{report.eligible_sessions.toLocaleString()} sessions in range</p>
          {previous && (
            <p className="mt-2 text-xs text-muted-foreground">
              {previous.eligible_sessions
                ? <>Previous period: {percent(previous.conversion_rate)}{change !== null && ` (${change} pp)`}</>
                : "No sessions in the previous period."}
            </p>
          )}
        </Card>
      </div>
      <p className="text-sm text-muted-foreground">
        Tracking <code className="break-all text-foreground">{goal.event_name}</code> for sessions that started in this date range.
      </p>
      <GoalBreakdownTable rows={report.landing_pages} dimension="Landing page" />
      <GoalBreakdownTable rows={report.sources} dimension="Source" />
    </div>
  );
}

function percent(value: number): string {
  return `${value.toLocaleString(undefined, { maximumFractionDigits: 1 })}%`;
}

function GoalBreakdownTable({ rows, dimension }: { rows: GoalBreakdown[]; dimension: "Landing page" | "Source" }) {
  const columns: ReportColumn<GoalBreakdown>[] = [
    { key: "label", label: dimension, value: (row) => row.label },
    { key: "event_count", label: "Events", numeric: true, value: (row) => row.event_count },
    { key: "converted_sessions", label: "Converted sessions", numeric: true, value: (row) => row.converted_sessions },
    { key: "eligible_sessions", label: "Sessions", numeric: true, value: (row) => row.eligible_sessions },
    {
      key: "conversion_rate", label: "Conversion rate (%)", numeric: true,
      value: (row) => row.conversion_rate, render: (row) => percent(row.conversion_rate),
    },
  ];
  return (
    <ReportTable
      title={`By ${dimension.toLowerCase()}`}
      rows={rows}
      columns={columns}
      rowKey={(row) => row.label}
      searchPlaceholder={`Search by ${dimension.toLowerCase()}…`}
      csvFilename={dimension === "Source" ? "goal-sources" : "goal-landing-pages"}
      emptyMessage="No sessions started in this range."
      defaultSortKey="converted_sessions"
    />
  );
}
