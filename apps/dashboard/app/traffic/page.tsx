"use client";
/* eslint-disable react-hooks/set-state-in-effect -- intentional refetch when project/range changes */

import { useEffect, useState } from "react";
import { getSummary, getTraffic, type AnalyticsSummary, type TrafficData } from "@/lib/api";
import { useProject } from "@/lib/project-context";
import ReportHeader from "@/components/ReportHeader";
import { ErrorState, ReportLoading } from "@/components/ReportStates";
import ReportTable from "@/components/ReportTable";
import TrafficChart from "@/components/TrafficChart";
import Card from "@/components/ui/Card";

export default function TrafficPage() {
  const { selectedTrackingId, filteredRange: range, days } = useProject();
  const [traffic, setTraffic] = useState<TrafficData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  const [compare, setCompare] = useState(false);
  const [comparison, setComparison] = useState<AnalyticsSummary | null>(null);
  const [comparisonError, setComparisonError] = useState(false);

  useEffect(() => {
    if (!compare || !selectedTrackingId) return;
    let cancelled = false;
    setComparison(null);
    setComparisonError(false);
    getSummary(selectedTrackingId, range)
      .then((summary) => {
        if (!cancelled) setComparison(summary);
      })
      .catch(() => {
        if (!cancelled) setComparisonError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [compare, range, selectedTrackingId, attempt]);

  useEffect(() => {
    if (!selectedTrackingId) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    getTraffic(range, selectedTrackingId)
      .then((data) => {
        if (!cancelled) setTraffic(data);
      })
      .catch((e) => {
        if (!cancelled) setError(e.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [range, selectedTrackingId, attempt]);

  if (!selectedTrackingId && !loading) {
    return (
      <div className="page-content space-y-7">
        <ReportHeader showFilters title="Traffic" />
      </div>
    );
  }

  if (loading) {
    return <ReportLoading showFilters title="Traffic" variant="chart" />;
  }

  if (error) {
    return <ErrorState showFilters title="Traffic" message={error} onRetry={() => setAttempt((count) => count + 1)} />;
  }

  return (
    <div className="page-content space-y-7">
      <ReportHeader showFilters title="Traffic" />

      <section aria-label="Traffic comparison" className="space-y-3">
        <label className="inline-flex items-center gap-2 text-sm font-medium">
          <input
            type="checkbox"
            checked={compare}
            onChange={(event) => setCompare(event.target.checked)}
            className="size-4 accent-primary"
          />
          Compare with previous period
        </label>
        {compare && (comparisonError ? (
          <p role="alert" className="text-sm text-muted-foreground">
            Couldn’t load the comparison. Turn it off and back on to retry.
          </p>
        ) : comparison ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {[
              { label: "Page views", current: comparison.total_page_views, previous: comparison.prev_page_views, change: comparison.page_views_change },
              { label: "Unique visitors", current: comparison.unique_visitors, previous: comparison.prev_visitors, change: comparison.visitors_change },
            ].map(({ label, current, previous, change }) => (
              <Card key={label}>
                <h2 className="text-sm font-medium text-muted-foreground">{label}</h2>
                <p className="mt-1 text-2xl font-bold">{current.toLocaleString()}</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {previous.toLocaleString()} in the previous period
                  {change == null ? "" : ` (${change > 0 ? "+" : ""}${change.toFixed(1)}%)`}
                </p>
              </Card>
            ))}
          </div>
        ) : (
          <p role="status" className="text-sm text-muted-foreground">Loading comparison…</p>
        ))}
      </section>

      <TrafficChart data={traffic} days={days} tall />

      <ReportTable
        title="Traffic by day"
        rows={traffic}
        rowKey={(row) => row.date}
        csvFilename="traffic-daily"
        searchPlaceholder="Search dates…"
        emptyMessage="No traffic in this range yet."
        defaultSortKey="date"
        columns={[
          { key: "date", label: "Date", value: (row) => row.date },
          { key: "page_views", label: "Page Views", numeric: true, value: (row) => row.page_views },
          { key: "visitors", label: "Visitors", numeric: true, value: (row) => row.visitors },
        ]}
      />
    </div>
  );
}
