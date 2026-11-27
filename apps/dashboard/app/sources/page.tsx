"use client";
/* eslint-disable react-hooks/set-state-in-effect -- intentional refetch when project/range changes */

import { useEffect, useState } from "react";
import { getSources, getUTM, type TrafficSource, type UTMBreakdown, type UTMReport } from "@/lib/api";
import { useProject } from "@/lib/project-context";
import ReportHeader from "@/components/ReportHeader";
import { ErrorState, ReportLoading } from "@/components/ReportStates";
import ReportTable from "@/components/ReportTable";

export default function SourcesPage() {
  const { selectedTrackingId, filteredRange: range } = useProject();
  const [sources, setSources] = useState<TrafficSource[]>([]);
  const [utm, setUTM] = useState<UTMReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!selectedTrackingId) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    Promise.all([getSources(selectedTrackingId, range), getUTM(selectedTrackingId, range)])
      .then(([classified, campaigns]) => {
        if (cancelled) return;
        setSources(classified);
        setUTM(campaigns);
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
  }, [selectedTrackingId, range, attempt]);

  if (!selectedTrackingId && !loading) {
    return (
      <div className="page-content space-y-7">
        <ReportHeader showFilters title="Traffic Sources" />
      </div>
    );
  }

  if (loading) {
    return <ReportLoading showFilters title="Traffic Sources" variant="table" />;
  }

  if (error) {
    return <ErrorState showFilters title="Traffic Sources" message={error} onRetry={() => setAttempt((count) => count + 1)} />;
  }

  return (
    <div className="page-content space-y-7">
      <ReportHeader showFilters title="Traffic Sources" />

      <ReportTable
        rows={sources}
        rowKey={(source) => source.source}
        csvFilename="traffic-sources"
        searchPlaceholder="Search sources…"
        emptyMessage="No sources yet for this project and range."
        defaultSortKey="page_views"
        columns={[
          { key: "source", label: "Source", value: (source) => source.source },
          { key: "category", label: "Category", value: (source) => source.category },
          { key: "page_views", label: "Page Views", numeric: true, value: (source) => source.page_views },
          { key: "visitors", label: "Visitors", numeric: true, value: (source) => source.visitors },
          {
            key: "percentage",
            label: "Share",
            numeric: true,
            value: (source) => source.percentage,
            render: (source) => `${source.percentage.toFixed(1)}%`,
          },
        ]}
      />

      <UTMTable
        title="UTM Sources"
        entries={utm?.sources ?? []}
        csvFilename="utm-sources"
        emptyMessage="No tagged traffic yet. Add ?utm_source=… to links you share."
      />
      <UTMTable
        title="UTM Mediums"
        entries={utm?.mediums ?? []}
        csvFilename="utm-mediums"
        emptyMessage="No tagged traffic yet."
      />
      <UTMTable
        title="UTM Campaigns"
        entries={utm?.campaigns ?? []}
        csvFilename="utm-campaigns"
        emptyMessage="No tagged traffic yet. Add ?utm_campaign=… to links you share."
      />
    </div>
  );
}

function UTMTable({
  title,
  entries,
  csvFilename,
  emptyMessage,
}: {
  title: string;
  entries: UTMBreakdown[];
  csvFilename: string;
  emptyMessage: string;
}) {
  return (
    <section aria-label={title}>
      <h3 className="text-sm font-medium text-foreground mb-2">{title}</h3>
      <ReportTable
        rows={entries}
        rowKey={(entry) => entry.name}
        csvFilename={csvFilename}
        searchPlaceholder={`Search ${title.toLowerCase()}…`}
        emptyMessage={emptyMessage}
        defaultSortKey="page_views"
        columns={[
          { key: "name", label: "Name", value: (entry) => entry.name },
          { key: "page_views", label: "Page Views", numeric: true, value: (entry) => entry.page_views },
          { key: "visitors", label: "Visitors", numeric: true, value: (entry) => entry.visitors },
          {
            key: "percentage",
            label: "Share",
            numeric: true,
            value: (entry) => entry.percentage,
            render: (entry) => `${entry.percentage.toFixed(1)}%`,
          },
        ]}
      />
    </section>
  );
}
