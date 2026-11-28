"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useProject } from "@/lib/project-context";
import { createProject } from "@/lib/api";
import Badge from "@/components/ui/Badge";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import PageHeader from "@/components/ui/PageHeader";
import TextField from "@/components/ui/TextField";

const RETENTION_OPTIONS = [
  { value: 30, label: "30 days" },
  { value: 90, label: "90 days" },
  { value: 180, label: "180 days" },
  { value: 365, label: "365 days" },
];

const inputClass =
  "w-full rounded-lg border border-border bg-input px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/80 focus:border-ring disabled:cursor-not-allowed disabled:opacity-60";

function NewProjectForm({ onCreated, onCancel }: { onCreated: (trackingId: string) => void; onCancel: () => void }) {
  const [name, setName] = useState("");
  const [domains, setDomains] = useState("");
  const [timezone, setTimezone] = useState("");
  const [retentionDays, setRetentionDays] = useState(90);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      const allowed_domains = domains
        .split(",")
        .map((d) => d.trim())
        .filter(Boolean);
      const created = await createProject({
        name: name.trim(),
        ...(allowed_domains.length > 0 ? { allowed_domains } : {}),
        ...(timezone.trim() ? { timezone: timezone.trim() } : {}),
        retention_days: retentionDays,
      });
      onCreated(created.tracking_id);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to create project");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card as="form" onSubmit={submit} className="max-w-xl space-y-5 p-6">
      <h2 className="section-heading">New project</h2>

      <label className="block">
        <span className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-muted-foreground">
          Name
        </span>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="My site"
          required
          maxLength={255}
          className={inputClass}
        />
      </label>

      <label className="block">
        <span className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-muted-foreground">
          Allowed domains <span className="normal-case font-normal">(comma-separated, optional)</span>
        </span>
        <input
          value={domains}
          onChange={(e) => setDomains(e.target.value)}
          placeholder="example.com, www.example.com"
          className={`${inputClass} font-mono`}
        />
        <span className="mt-1 block text-xs text-muted-foreground">
          Events from other domains are rejected. Leave empty to accept from anywhere while testing.
        </span>
      </label>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Timezone <span className="normal-case font-normal">(optional)</span>
          </span>
          <input
            value={timezone}
            onChange={(e) => setTimezone(e.target.value)}
            placeholder="Africa/Addis_Ababa"
            className={`${inputClass} font-mono`}
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Retention
          </span>
          <select
            aria-label="Retention in days"
            value={retentionDays}
            onChange={(e) => setRetentionDays(Number(e.target.value))}
            className={inputClass}
          >
            {RETENTION_OPTIONS.map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {formError && (
        <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3.5 py-1.5 text-sm font-medium text-destructive dark:border-destructive/80 dark:bg-destructive/10">
          {formError}
        </p>
      )}

      <div className="flex flex-col sm:flex-row gap-2">
        <button
          type="submit"
          disabled={saving || !name.trim()}
          className="flex-1 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 disabled:bg-primary/40 py-2.5 px-4 text-sm font-medium shadow-sm shadow-primary/20"
        >
          {saving ? "Creating..." : "Create project"}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground hover:bg-muted disabled:hover:bg-muted/50"
        >
          Cancel
        </button>
      </div>
    </Card>
  );
}

export default function ProjectsPage() {
  const { projects, selectedTrackingId, selectProject } = useProject();
  const [showForm, setShowForm] = useState(false);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");

  const query = search.trim().toLowerCase();
  const isFiltered = query !== "" || status !== "all";
  const visibleProjects = projects.filter((project) => {
    const matchesStatus = status === "all" || project.enabled === (status === "active");
    const matchesSearch =
      !query || project.name.toLowerCase().includes(query) ||
      project.allowed_domains.some((domain) => domain.toLowerCase().includes(query));
    return matchesStatus && matchesSearch;
  });

  function clearFilters() {
    setSearch("");
    setStatus("all");
  }

  return (
    <div className="page-content space-y-7">
      <PageHeader
        title="Projects"
        description="Manage the sites you track."
        actions={
          !showForm ? (
            <Button
              type="button"
              fullWidth={false}
              onClick={() => setShowForm(true)}
              variant="default"
              size="sm"
            >
              New project
            </Button>
          ) : undefined
        }
      />

      {showForm && (
        <NewProjectForm
          onCancel={() => setShowForm(false)}
          onCreated={(trackingId) => {
            setShowForm(false);
            clearFilters();
            selectProject(trackingId);
            window.location.assign(new URL(`/install?project=${encodeURIComponent(trackingId)}`, window.location.origin));
          }}
        />
      )}

      {projects.length > 0 && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-0 w-full sm:max-w-sm">
              <TextField
                label="Search projects"
                type="search"
                placeholder="Name or domain"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>
            <label className="block">
              <span className="mb-1.5 block text-sm font-bold">Tracking status</span>
              <select
                className={inputClass}
                value={status}
                onChange={(event) => setStatus(event.target.value)}
              >
                <option value="all">All statuses</option>
                <option value="active">Active</option>
                <option value="disabled">Disabled</option>
              </select>
            </label>
            {isFiltered && (
              <Button type="button" variant="ghost" fullWidth={false} onClick={clearFilters}>
                Clear filters
              </Button>
            )}
          </div>
          <p role="status" className="text-sm text-muted-foreground">
            {visibleProjects.length === 0 ? "No projects match. Try a different name, domain, or status." :
              isFiltered ? `Showing ${visibleProjects.length} of ${projects.length} projects` : ""}
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {visibleProjects.map((project) => {
          const isSelected = project.tracking_id === selectedTrackingId;
          return (
            <Card
              key={project.id}
              className={isSelected ? "ring-1 ring-ring" : ""}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="section-heading line-clamp-2">{project.name}</h2>
                  <p className="mt-1 truncate font-mono text-xs text-muted-foreground">{project.tracking_id}</p>
                </div>
                <Badge tone={project.enabled ? "success" : "neutral"}>
                  {project.enabled ? "Active" : "Disabled"}
                </Badge>
              </div>
              <dl className="mt-5 grid grid-cols-2 gap-3 rounded-xl bg-input p-3 text-sm">
                <div><dt className="text-xs font-semibold text-muted-foreground">Timezone</dt><dd className="mt-1 break-words font-bold">{project.timezone}</dd></div>
                <div><dt className="text-xs font-semibold text-muted-foreground">Retention</dt><dd className="mt-1 font-bold">{project.retention_days} days</dd></div>
                <div className="col-span-2"><dt className="text-xs font-semibold text-muted-foreground">Domains</dt><dd className="mt-1 break-words font-bold">{project.allowed_domains.join(", ") || "All domains"}</dd></div>
              </dl>
              <div className="mt-4 flex flex-wrap items-center gap-4 text-sm">
                <Button type="button" variant="outline" size="sm" fullWidth={false} disabled={isSelected} onClick={() => selectProject(project.tracking_id)}>
                  {isSelected ? "Selected" : "Select"}
                </Button>
                <Link className="font-medium text-primary underline-offset-2 hover:underline" href={`/install?project=${encodeURIComponent(project.tracking_id)}`} onClick={() => selectProject(project.tracking_id)}>
                  Install
                </Link>
                <Link className="font-medium text-primary underline-offset-2 hover:underline" href={`/settings?project=${encodeURIComponent(project.tracking_id)}`} onClick={() => selectProject(project.tracking_id)}>
                  Settings
                </Link>
              </div>
            </Card>
          );
        })}
      </div>

      {projects.length > 0 && (
        <details className="text-sm text-muted-foreground">
          <summary className="cursor-pointer font-medium text-primary underline underline-offset-2 hover:underline">Or create via the API</summary>
          <pre className="mt-3 overflow-x-auto rounded-xl bg-rail p-3 font-mono text-xs text-rail-text">
{`curl -X POST $API/v1/analytics/projects \\
  -H "Authorization: Bearer $KEY" \\
  -H 'Content-Type: application/json' \\
  -d '{"name":"My site","allowed_domains":["example.com"]}'`}
          </pre>
        </details>
      )}
    </div>
  );
}
