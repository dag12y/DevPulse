"use client";
/* eslint-disable react-hooks/set-state-in-effect -- intentional refetch when project/range changes */

import { useEffect, useState } from "react";
import { getSummary, getTraffic, getTopPages, type AnalyticsSummary, type TrafficData, type TopPage } from "@/lib/api";
import { useProject } from "@/lib/project-context";
import ReportHeader from "@/components/ReportHeader";
import { ErrorState, ReportLoading } from "@/components/ReportStates";
import ReportTable from "@/components/ReportTable";
import TrafficChart from "@/components/TrafficChart";
import Card from "@/components/ui/Card";

export default function OverviewPage() {
  const { selectedTrackingId, days, range } = useProject();
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [traffic, setTraffic] = useState<TrafficData[]>([]);
  const [topPages, setTopPages] = useState<TopPage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!selectedTrackingId) {
      setLoading(false);
      return;
    }
    let current = true;
    setLoading(true);
    setError(null);
    Promise.all([
      getSummary(selectedTrackingId, range),
      getTraffic(range, selectedTrackingId),
      getTopPages(10, selectedTrackingId, range),
    ])
      .then(([s, t, p]) => {
        if (!current) return;
        setSummary(s);
        setTraffic(t);
        setTopPages(p);
      })
      .catch((e) => {
        if (current) setError(e.message);
      })
      .finally(() => {
        if (current) setLoading(false);
      });
    return () => { current = false; };
  }, [selectedTrackingId, range, attempt]);

  if (!selectedTrackingId && !loading) {
    return (
      <div className="page-content space-y-7">
        <ReportHeader title="Overview" />
      </div>
    );
  }

  if (loading) {
    return <ReportLoading title="Overview" variant="cards" />;
  }

  if (error) {
    return <ErrorState title="Overview" message={error} onRetry={() => setAttempt((count) => count + 1)} />;
  }

  const metrics = [
    { label: "Page views", value: summary?.total_page_views ?? 0, change: summary?.page_views_change },
    { label: "Unique visitors", value: summary?.unique_visitors ?? 0, change: summary?.visitors_change },
    { label: "Sessions", value: summary?.sessions ?? 0, change: summary?.sessions_change },
    {
      label: "Bounce rate",
      value: `${((summary?.bounce_rate ?? 0) * 100).toFixed(1)}%`,
      detail: summary ? `${formatPoints(summary.bounce_rate_change)} pts vs prior` : undefined,
    },
    { label: "Avg. visit", value: formatDuration(summary?.avg_session_duration ?? 0) },
  ];

  return (
    <div className="page-content space-y-7">
      <ReportHeader title="Overview" />

      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-border bg-border sm:grid-cols-3 xl:grid-cols-5 [&>div:last-child]:col-span-2 sm:[&>div:last-child]:col-span-1">
        {metrics.map(({ label, value, change, detail }) => (
          <div key={label} className="min-w-0 bg-card px-4 py-4 sm:px-5 sm:py-5">
            <dt className="text-xs font-bold text-muted-foreground sm:text-sm">{label}</dt>
            <dd className="mt-2 text-[clamp(1.55rem,3vw,2.55rem)] leading-none font-extrabold tracking-[-0.075em] text-foreground tabular-nums">
              {typeof value === "number" ? value.toLocaleString() : value}
            </dd>
            {change != null ? (
              <dd className={`mt-3 inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums ${change >= 0 ? "bg-accent text-accent-foreground" : "bg-destructive/10 text-destructive"}`}>
                <span aria-hidden="true">{change >= 0 ? "↗" : "↘"}</span>
                {formatPoints(change)}% vs prior
              </dd>
            ) : detail && <dd className="mt-3 text-[11px] font-bold text-muted-foreground tabular-nums">{detail}</dd>}
          </div>
        ))}
      </dl>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,2.25fr)_minmax(14rem,1fr)]">
        <TrafficChart data={traffic} days={days} />
        <AudienceCard fresh={summary?.new_visitors ?? 0} returning={summary?.returning_visitors ?? 0} />
      </div>

      <ReportTable
        title="Top pages"
        rows={topPages}
        rowKey={(page) => page.path}
        csvFilename="overview-top-pages"
        searchPlaceholder="Search paths…"
        emptyMessage="No page views yet. Install the tracker, then visit your site."
        defaultSortKey="views"
        columns={[
          { key: "path", label: "Path", value: (page) => page.path },
          { key: "views", label: "Views", numeric: true, value: (page) => page.views },
          { key: "unique_visitors", label: "Visitors", numeric: true, value: (page) => page.unique_visitors },
        ]}
      />
    </div>
  );
}

function AudienceCard({ fresh, returning }: { fresh: number; returning: number }) {
  const total = fresh + returning;
  const share = total > 0 ? (fresh / total) * 100 : 0;
  const segments = [
    { label: "New", count: fresh, color: "bg-chart-views" },
    { label: "Returning", count: returning, color: "bg-chart-visitors" },
  ];
  return (
    <Card as="section" className="flex flex-col">
      <h2 className="section-heading">Visitor mix</h2>
      <div className="flex flex-1 items-center justify-center py-6">
        <div
          className="grid size-36 place-items-center rounded-full bg-muted sm:size-40"
          style={total ? { background: `conic-gradient(var(--chart-views) 0 ${share}%, var(--chart-visitors) ${share}% 100%)` } : undefined}
        >
          <div className="grid size-[78%] place-content-center rounded-full bg-card text-center">
            <span className="text-3xl font-extrabold tracking-[-0.075em] tabular-nums">{total.toLocaleString()}</span>
            <span className="text-xs font-bold text-muted-foreground">Visitors</span>
          </div>
        </div>
      </div>
      <dl className="divide-y divide-border border-t border-border">
        {segments.map(({ label, count, color }) => (
          <div key={label} className="flex items-center justify-between gap-2 py-2.5 text-sm">
            <dt className="flex items-center gap-2 font-semibold text-muted-foreground"><span aria-hidden="true" className={`size-2.5 rounded-full ${color}`} />{label}</dt>
            <dd className="text-right font-extrabold text-foreground tabular-nums">
              {count.toLocaleString()} <span className="text-xs font-medium text-muted-foreground">· {total ? (count / total * 100).toFixed(0) : 0}%</span>
            </dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

function formatPoints(change: number): string {
  const sign = change >= 0 ? "+" : "";
  return `${sign}${(change).toFixed(1)}`;
}

function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "0s";
  const total = Math.round(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const rest = total % 60;
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m ${rest}s`;
  return `${rest}s`;
}
