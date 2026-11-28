"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { useProject } from "@/lib/project-context";
import DateRangeSelector from "@/components/DateRangeSelector";
import ReportFiltersForm from "@/components/ReportFiltersForm";
import { writeReportFilters } from "@/lib/report-filters";
import Card from "@/components/ui/Card";
import PageHeader from "@/components/ui/PageHeader";

interface ReportHeaderProps {
  title: string;
  description?: string;
  showDateRange?: boolean;
  showFilters?: boolean;
  showSaveReport?: boolean;
  linkParams?: Record<string, string>;
}

export default function ReportHeader({
  title, description, showDateRange = true, showFilters = false, showSaveReport = true, linkParams,
}: ReportHeaderProps) {
  const pathname = usePathname();
  const { selectedMembership, usingEnvKey } = useAuth();
  const { selectedProject, presetDays, customRange, filters, setFilters, loading, error } = useProject();
  const [copyResult, setCopyResult] = useState<{ url: string; copied: boolean } | null>(null);
  const canSave = showSaveReport && (usingEnvKey || selectedMembership?.role === "owner" || selectedMembership?.role === "admin");
  const actionClass = "rounded-lg border border-border bg-card px-3 py-2 text-sm font-medium text-foreground hover:bg-muted";
  const params = new URLSearchParams(linkParams);
  if (selectedProject) params.set("project", selectedProject.tracking_id);
  if (showDateRange) {
    if (customRange) {
      params.set("start", customRange.start);
      params.set("end", customRange.end);
    } else {
      params.set("days", String(presetDays));
    }
  }
  if (showFilters) writeReportFilters(params, filters);
  const reportPath = `${pathname}?${params}`;

  async function copyReportLink() {
    const url = new URL(reportPath, window.location.origin);
    try {
      await navigator.clipboard.writeText(url.href);
      setCopyResult({ url: reportPath, copied: true });
    } catch {
      setCopyResult({ url: reportPath, copied: false });
    }
  }

  const context = selectedProject && (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <span className="font-bold text-foreground">{selectedProject.name}</span>
      <span aria-hidden="true">/</span>
      <span>{selectedProject.timezone}</span>
    </span>
  );

  return (
    <div className="space-y-4">
      <PageHeader
        title={title}
        description={description ?? (loading ? "Loading project…" : context)}
        actions={!loading && selectedProject && (showDateRange || canSave) ? (
          <>
            {showDateRange && <DateRangeSelector />}
            {showDateRange && (
              <button
                type="button"
                onClick={copyReportLink}
                className={actionClass}
              >
                Copy report link
              </button>
            )}
            {canSave && (
              <Link
                className={actionClass}
                href={{
                  pathname: "/saved-reports",
                  query: { project: selectedProject.tracking_id, view: reportPath },
                }}
              >
                Save report
              </Link>
            )}
          </>
        ) : undefined}
      />
      <p role="status" className="text-xs text-muted-foreground empty:sr-only">
        {copyResult?.url === reportPath && (copyResult.copied ? "Link copied" : "Couldn’t copy the link")}
      </p>

      {!loading && selectedProject && showFilters && <ReportFiltersForm filters={filters} onApply={setFilters} />}

      {error ? (
        <Card role="alert" className="border-destructive/30 bg-destructive/5">
          <h2 className="section-heading">Couldn’t load projects</h2>
          <p className="mt-1.5 text-sm text-muted-foreground">{error}</p>
        </Card>
      ) : !loading && !selectedProject && (
        <Card as="section" className="p-6 sm:p-9">
          <h2 className="section-heading">Connect a site to see analytics</h2>
          <p className="mt-2 max-w-lg text-sm leading-6 text-muted-foreground">
            Create a project for your site, then copy its tracker script from the Install page.
          </p>
          <Link className="mt-5 inline-flex rounded-lg bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground hover:bg-primary/90" href="/projects">
            Go to Projects
          </Link>
        </Card>
      )}
    </div>
  );
}
