"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useProject } from "@/lib/project-context";
import { createProject } from "@/lib/api";
import Badge from "@/components/ui/Badge";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import PageHeader from "@/components/ui/PageHeader";

const RETENTION_OPTIONS = [
  { value: 30, label: "30 days" },
  { value: 90, label: "90 days" },
  { value: 180, label: "180 days" },
  { value: 365, label: "365 days" },
];

const inputClass =
  "w-full rounded-lg border border-input bg-input px-3 py-2 text-sm placeholder:text-zinc-400 focus:border-ring focus:ring-2 focus:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 dark:text-zinc-100 dark:bg-zinc-900 dark:placeholder:text-zinc-500";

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
      <h3 className="font-semibold text-zinc-900 dark:text-white">New project</h3>

      <label className="block">
        <span className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-zinc-500">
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
        <span className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-zinc-500">
          Allowed domains <span className="normal-case font-normal">(comma-separated, optional)</span>
        </span>
        <input
          value={domains}
          onChange={(e) => setDomains(e.target.value)}
          placeholder="example.com, www.example.com"
          className={`${inputClass} font-mono`}
        />
        <span className="mt-1 block text-xs text-zinc-500">
          Events from other domains are rejected. Leave empty to accept from anywhere while testing.
        </span>
      </label>

      <div className="grid grid-cols-1 gap-3">
        <label className="block">
          <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-zinc-500">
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
          <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-zinc-500">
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
  const { projects, selectedTrackingId, selectProject, refresh } = useProject();
  const [showForm, setShowForm] = useState(false);

  return (
    <div className="p-6 space-y-6">
      <PageHeader
        title="Projects"
        description="Create tracking projects, switch context, and grab install snippets."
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
            selectProject(trackingId);
            refresh();
          }}
        />
      )}

      <div className="grid grid-cols-1 gap-4">
        {projects.map((project) => {
          const isSelected = project.tracking_id === selectedTrackingId;
          return (
            <Card
              key={project.id}
              className={isSelected ? "border-primary ring-1 ring-primary/50 dark:border-primary/20" : ""}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-semibold text-zinc-900 dark:text-white line-clamp-2">{project.name}</h3>
                  <p className="text-sm text-zinc-500 dark:text-zinc-400 line-clamp-1">{project.tracking_id}</p>
                </div>
                <Badge tone={project.enabled ? "success" : "neutral"}>
                  {project.enabled ? "Active" : "Disabled"}
                </Badge>
              </div>
              <div className="mt-3 space-y-1 text-sm text-zinc-600 dark:text-zinc-400">
                <p>Timezone: {project.timezone}</p>
                <p>Retention: {project.retention_days} days</p>
                <p>Domains: {project.allowed_domains.join(", ") || "All domains"}</p>
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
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
        <details className="text-sm text-zinc-600 dark:text-zinc-400">
          <summary className="cursor-pointer font-medium text-primary underline underline-offset-2 hover:underline dark:text-primary-200">Or create via the API</summary>
          <pre className="mt-3 overflow-x-auto rounded-xl bg-zinc-950 p-3 font-mono text-xs text-zinc-100">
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
