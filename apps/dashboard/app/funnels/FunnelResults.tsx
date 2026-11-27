"use client";

import { useEffect, useState } from "react";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import type { ReportRange } from "@/lib/api";
import { getFunnelReport, type Funnel, type FunnelReport } from "@/lib/funnels-api";

const count = new Intl.NumberFormat();
const rate = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });

export default function FunnelResults({
  projectId, funnel, range,
}: {
  projectId: string;
  funnel: Funnel;
  range: ReportRange;
}) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{
    funnel: Funnel;
    range: ReportRange;
    attempt: number;
    report?: FunnelReport;
    error?: string;
  }>();

  useEffect(() => {
    const controller = new AbortController();
    getFunnelReport(projectId, funnel.id, range, controller.signal)
      .then((report) => {
        if (!controller.signal.aborted) setResult({ funnel, range, attempt, report });
      })
      .catch((error: Error) => {
        if (!controller.signal.aborted) setResult({ funnel, range, attempt, error: error.message });
      });
    return () => controller.abort();
  }, [projectId, funnel, range, attempt]);

  const active = result?.funnel === funnel && result.range === range && result.attempt === attempt ? result : null;
  if (active?.error) {
    return (
      <Card>
        <p role="alert" className="mb-2 text-sm text-destructive">{active.error}</p>
        <Button type="button" variant="outline" size="sm" fullWidth={false} onClick={() => setAttempt((n) => n + 1)}>
          Retry
        </Button>
      </Card>
    );
  }
  if (!active?.report) {
    return <Card role="status" className="text-sm text-muted-foreground">Loading funnel…</Card>;
  }
  const { report } = active;
  return (
    <Card as="section" aria-label="Funnel results" className="space-y-5">
      <dl className="grid gap-3 sm:grid-cols-3">
        {[
          ["Started sessions", count.format(report.started_sessions)],
          ["Completed sessions", count.format(report.completed_sessions)],
          ["Completion rate", report.started_sessions ? `${rate.format(report.conversion_rate)}%` : "—"],
        ].map(([label, value]) => (
          <div key={label}>
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="text-2xl font-bold">{value}</dd>
          </div>
        ))}
      </dl>
      {report.started_sessions === 0 && (
        <p className="text-sm text-muted-foreground">No sessions reached the first step in this date range.</p>
      )}
      <ol className="space-y-4">
        {report.steps.map((step, index) => (
          <li key={index} className="space-y-1.5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="min-w-0 break-all text-sm font-semibold">
                <span className="mr-2 font-normal text-muted-foreground">
                  {index + 1}. {step.type === "page_view" ? "Page view" : "Event"}
                </span>
                {step.value}
              </p>
              <p className="text-sm tabular-nums">
                {count.format(step.sessions)} sessions ({rate.format(step.percent_of_started)}%)
              </p>
            </div>
            <progress
              value={step.percent_of_started} max={100}
              aria-label={`Step ${index + 1} share of started sessions`}
              className="block h-2 w-full overflow-hidden rounded-full accent-primary [&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-value]:bg-primary [&::-moz-progress-bar]:bg-primary"
            />
            {index > 0 && report.steps[index - 1].sessions > 0 && (
              <p className="text-xs text-muted-foreground">
                {count.format(step.dropoff)} dropped off ({rate.format(step.dropoff_rate)}% of the previous step)
              </p>
            )}
          </li>
        ))}
      </ol>
    </Card>
  );
}
