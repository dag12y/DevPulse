"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { deleteProject, updateProject, type Project } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { useProject } from "@/lib/project-context";
import ReportHeader from "@/components/ReportHeader";
import { ErrorState, ReportLoading } from "@/components/ReportStates";
import Card from "@/components/ui/Card";

const RETENTION_OPTIONS = [30, 90, 180, 365];

const inputClass =
  "w-full rounded-lg border border-border bg-input px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/80 focus:border-ring disabled:cursor-not-allowed disabled:opacity-60";

function SectionCard({
  title,
  danger = false,
  children,
}: {
  title: string;
  danger?: boolean;
  children: ReactNode;
}) {
  return (
    <Card as="section" className={`space-y-4 ${danger ? "border-destructive/35" : ""}`}>
      <h2 className={`section-heading ${danger ? "text-destructive" : ""}`}>
        {title}
      </h2>
      {children}
    </Card>
  );
}

export default function SettingsPage() {
  const { selectedProject, loading, error, refresh } = useProject();
  const { selectedMembership } = useAuth();
  const canEdit = selectedMembership?.role !== "viewer";

  if (loading) {
    return <ReportLoading title="Settings" />;
  }

  if (error) {
    return <ErrorState title="Settings" message={error} onRetry={refresh} />;
  }

  return (
    <div className="page-content space-y-7">
      <ReportHeader title="Settings" showDateRange={false} showSaveReport={false} />
      {selectedProject && (
        <div className="grid max-w-6xl items-start gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
          <GeneralSettings
            key={`general-${selectedProject.id}`}
            project={selectedProject}
            canEdit={canEdit}
            onSaved={refresh}
          />
          <div className="space-y-4">
            <TrackingDetails key={`tracking-${selectedProject.id}`} project={selectedProject} />
            <DangerZone
              key={`danger-${selectedProject.id}`}
              project={selectedProject}
              canEdit={canEdit}
              onDeleted={refresh}
            />
          </div>
        </div>
      )}
    </div>
  );
}

function TrackingDetails({ project }: { project: Project }) {
  const [copied, setCopied] = useState(false);

  const copyTrackingID = async () => {
    try {
      await navigator.clipboard.writeText(project.tracking_id);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <SectionCard title="Tracking">
      <div className="space-y-2 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-muted-foreground">Tracking ID:</span>
          <code className="rounded-md bg-secondary px-2 py-0.5 font-mono text-foreground">
            {project.tracking_id}
          </code>
          <button
            type="button"
            onClick={copyTrackingID}
            className="rounded-lg border border-border px-2 py-1 text-xs font-medium hover:bg-input focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring hover:bg-secondary"
          >
            {copied ? "Copied!" : "Copy"}
          </button>
        </div>
        <p className="text-muted-foreground">
          Enabled: {project.enabled ? "yes" : "no"} · Timezone: {project.timezone} · Retention:{" "}
          {project.retention_days} days
        </p>
        <p className="text-muted-foreground">
          Domains: {project.allowed_domains.join(", ") || "All domains"}
        </p>
      </div>
    </SectionCard>
  );
}

function GeneralSettings({
  project,
  canEdit,
  onSaved,
}: {
  project: Project;
  canEdit: boolean;
  onSaved: () => void;
}) {
  const [name, setName] = useState(project.name);
  const [domains, setDomains] = useState(project.allowed_domains.join(", "));
  const [timezone, setTimezone] = useState(project.timezone);
  const [retentionDays, setRetentionDays] = useState(project.retention_days);
  const [enabled, setEnabled] = useState(project.enabled);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const dirty =
    name !== project.name ||
    domains !== project.allowed_domains.join(", ") ||
    timezone !== project.timezone ||
    retentionDays !== project.retention_days ||
    enabled !== project.enabled;

  const reset = () => {
    setName(project.name);
    setDomains(project.allowed_domains.join(", "));
    setTimezone(project.timezone);
    setRetentionDays(project.retention_days);
    setEnabled(project.enabled);
    setFormError(null);
    setSaved(false);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canEdit || saving || !name.trim()) return;
    setSaving(true);
    setFormError(null);
    setSaved(false);
    try {
      await updateProject(project.id, {
        name: name.trim(),
        allowed_domains: domains
          .split(",")
          .map((d) => d.trim().toLowerCase())
          .filter(Boolean),
        timezone: timezone.trim() || project.timezone,
        retention_days: retentionDays,
        enabled,
      });
      setSaved(true);
      onSaved();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to save settings");
    } finally {
      setSaving(false);
    }
  };

  return (
    <SectionCard title="General">
      <form onSubmit={submit} className="space-y-4">
        <label className="block">
          <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Name
          </span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            maxLength={255}
            disabled={!canEdit || saving}
            className={inputClass}
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Allowed domains <span className="normal-case font-normal">(comma-separated)</span>
          </span>
          <input
            value={domains}
            onChange={(e) => setDomains(e.target.value)}
            placeholder="example.com, www.example.com"
            disabled={!canEdit || saving}
            className={`${inputClass} font-mono`}
          />
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block">
            <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Timezone
            </span>
            <input
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              disabled={!canEdit || saving}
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
              disabled={!canEdit || saving}
              className={inputClass}
            >
              {RETENTION_OPTIONS.map((days) => (
                <option key={days} value={days}>
                  {days} days
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="flex items-center gap-2 text-sm text-foreground">
          <input
            type="checkbox"
            checked={enabled}
            disabled={!canEdit || saving}
            onChange={(e) => setEnabled(e.target.checked)}
            className="h-4 w-4 rounded border-border accent-primary"
          />
          Accept events for this project
        </label>
        {!enabled && (
          <p className="text-xs text-muted-foreground">
            Disabled: the tracking script is rejected until this is re-enabled.
          </p>
        )}

        {formError && (
          <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-800/60 dark:bg-red-950/40 dark:text-red-300">
            {formError}
          </p>
        )}
        {saved && !dirty && (
          <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300">
            Settings saved.
          </p>
        )}
        {!canEdit && (
          <p className="text-xs text-muted-foreground">
            Viewers have read-only access. Ask an owner or admin to make changes.
          </p>
        )}

        <div className="flex gap-2">
          <button
            type="submit"
            disabled={!canEdit || saving || !dirty || !name.trim()}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-sm shadow-primary/15 hover:bg-primary/85 disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save changes"}
          </button>
          <button type="button" onClick={reset} disabled={!dirty || saving} className="rounded-lg border border-border px-3 py-2 text-sm font-medium hover:bg-input disabled:opacity-50 hover:bg-secondary">
            Reset
          </button>
        </div>
      </form>
    </SectionCard>
  );
}

function DangerZone({
  project,
  canEdit,
  onDeleted,
}: {
  project: Project;
  canEdit: boolean;
  onDeleted: () => void;
}) {
  const [confirmName, setConfirmName] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const matches = confirmName === project.name;

  const remove = async () => {
    if (!matches || !canEdit || deleting) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteProject(project.id);
      onDeleted();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "Failed to delete project");
    } finally {
      setDeleting(false);
      setConfirmName("");
    }
  };

  return (
    <SectionCard title="Danger zone" danger>
      <p className="text-sm text-muted-foreground">
        Deleting this project permanently removes its visitors, sessions, and page views. The
        tracking ID stops working immediately. This cannot be undone.
      </p>
      <label className="block">
        <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-muted-foreground">
          Type <span className="normal-case font-mono">{project.name}</span> to confirm
        </span>
        <input
          value={confirmName}
          onChange={(e) => setConfirmName(e.target.value)}
          placeholder={project.name}
          disabled={!canEdit || deleting}
          className={inputClass}
        />
      </label>
      {deleteError && (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-800/60 dark:bg-red-950/40 dark:text-red-300">
          {deleteError}
        </p>
      )}
      <button
        type="button"
        onClick={remove}
        disabled={!canEdit || deleting || !matches}
        className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-red-500 disabled:opacity-50"
      >
        {deleting ? "Deleting..." : "Delete project"}
      </button>
      {!canEdit && <p className="text-xs text-muted-foreground">Viewers cannot delete projects.</p>}
    </SectionCard>
  );
}
