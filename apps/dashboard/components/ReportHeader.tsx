"use client";

import Link from "next/link";
import { useProject } from "@/lib/project-context";
import DateRangeSelector from "@/components/DateRangeSelector";
import Card from "@/components/ui/Card";
import PageHeader from "@/components/ui/PageHeader";

interface ReportHeaderProps {
  title: string;
  description?: string;
  showDateRange?: boolean;
}

export default function ReportHeader({ title, description, showDateRange = true }: ReportHeaderProps) {
  const { selectedProject, loading, error } = useProject();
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
        actions={!loading && selectedProject && showDateRange ? <DateRangeSelector /> : undefined}
      />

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
