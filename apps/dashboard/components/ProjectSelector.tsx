"use client";

import Link from "next/link";
import { useProject } from "@/lib/project-context";

export default function ProjectSelector() {
  const { projects, selectedTrackingId, selectProject, loading } = useProject();

  if (loading || projects.length === 0) {
    return (
      <div className="context-control min-h-9 text-xs font-bold text-muted-foreground">
        {loading ? "Loading projects…" : <Link className="text-primary underline-offset-2 hover:underline" href="/projects">No projects yet</Link>}
      </div>
    );
  }

  return (
    <label className="context-control">
      <span className="sr-only">Project</span>
      <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full border-2 border-chart-views" />
      <select
        aria-label="Select analytics project"
        value={selectedTrackingId ?? ""}
        onChange={(event) => selectProject(event.target.value)}
      >
        {projects.map((project) => (
          <option key={project.tracking_id} value={project.tracking_id}>{project.name}</option>
        ))}
      </select>
    </label>
  );
}
