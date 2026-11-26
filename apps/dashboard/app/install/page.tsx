"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { getTrackingStatus } from "@/lib/api";
import { useProject } from "@/lib/project-context";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import PageHeader from "@/components/ui/PageHeader";

const INGEST_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";
const TRACKER_URL =
  process.env.NEXT_PUBLIC_TRACKER_URL || `${INGEST_URL}/analytics.js`;

function TrackingStatus({ trackingId }: { trackingId: string }) {
  const [status, setStatus] = useState<"checking" | "waiting" | "received" | "error">("checking");

  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function check() {
      try {
        const result = await getTrackingStatus(trackingId, controller.signal);
        if (controller.signal.aborted) return;
        if (result.has_page_views) {
          setStatus("received");
          return;
        }
        setStatus("waiting");
      } catch {
        if (controller.signal.aborted) return;
        setStatus("error");
      }
      timer = setTimeout(check, 5000);
    }
    void check();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [trackingId]);

  return (
    <p role="status" className="mt-4 rounded-lg bg-secondary p-3 text-sm font-semibold text-foreground">
      {status === "checking" && "Checking for page views."}
      {status === "waiting" && "Waiting for a page view. Open your site with the tracker installed."}
      {status === "received" && "Page view received. Tracking is working for this project."}
      {status === "error" && "Couldn’t check for page views. Retrying shortly."}
    </p>
  );
}

export default function InstallPage() {
  const { projects, selectedProject, selectedTrackingId, selectProject } = useProject();
  const [copied, setCopied] = useState(false);

  const trackingId = selectedTrackingId ?? projects[0]?.tracking_id ?? "dp_YOUR_TRACKING_ID";

  const versionedTrackerUrl = useMemo(() => {
    const version = process.env.NEXT_PUBLIC_TRACKER_VERSION;
    if (version) {
      return TRACKER_URL.replace("/analytics.js", `/analytics-${version}.js`);
    }
    return TRACKER_URL;
  }, []);

  const snippet = useMemo(
    () =>
      [
        "<script",
        `  src="${TRACKER_URL}"`,
        `  data-project="${trackingId}"`,
        `  data-endpoint="${INGEST_URL}/v1/analytics/events"`,
        "  defer>",
        "</script>",
      ].join("\n"),
    [trackingId],
  );

  const nextSnippet = useMemo(
    () =>
      [
        "<Script",
        `  src="${TRACKER_URL}"`,
        `  data-project="${trackingId}"`,
        `  data-endpoint="${INGEST_URL}/v1/analytics/events"`,
        '  strategy="afterInteractive"',
        "/>",
      ].join("\n"),
    [trackingId],
  );

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(snippet);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="page-content space-y-7">
      <PageHeader
        title="Install tracker"
        description="Add the tracker to your site and confirm it receives a page view."
        actions={projects.length > 1 ? (
          <label className="context-control">
            <span className="sr-only">Project for this snippet</span>
            <select aria-label="Select project for install snippet" value={trackingId} onChange={(event) => selectProject(event.target.value)}>
              {projects.map((project) => (
                <option key={project.tracking_id} value={project.tracking_id}>{project.name}</option>
              ))}
            </select>
          </label>
        ) : undefined}
      />

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <Card as="section">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="section-heading">Script tag</h2>
            <Button type="button" variant="outline" size="sm" fullWidth={false} onClick={copy} aria-live="polite">
              {copied ? "Copied!" : "Copy"}
            </Button>
          </div>
          <p className="mt-2 text-sm text-muted-foreground">Paste the tag before <code>&lt;/body&gt;</code> on pages you want to track.</p>
          <pre className="mt-4 overflow-x-auto rounded-xl bg-rail p-4 font-mono text-xs leading-6 text-rail-text">{snippet}</pre>
          {selectedProject && (
            <p className="mt-3 break-words text-xs text-muted-foreground">
              Allowed domains: {selectedProject.allowed_domains.join(", ") || "All domains"}
            </p>
          )}
        </Card>

        <Card as="section">
          <h2 className="section-heading">Verify installation</h2>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">Open a page on your site after publishing the snippet.</p>
          {selectedProject ? (
            <TrackingStatus key={selectedProject.tracking_id} trackingId={selectedProject.tracking_id} />
          ) : (
            <p className="mt-4 text-sm"><Link href="/projects" className="font-bold text-primary underline">Create a project</Link> to check for page views.</p>
          )}
          <div className="mt-4 flex flex-wrap items-center gap-4 text-sm">
            <Link className="font-bold text-primary underline-offset-2 hover:underline" href="/realtime">Open Real-time</Link>
            <Link className="font-bold text-primary underline-offset-2 hover:underline" href="/">Open Overview</Link>
          </div>
        </Card>
      </div>

      <Card as="section">
        <h2 className="section-heading">Next.js or a React SPA</h2>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          In Next.js, use <code>next/script</code> in your root layout. In other React apps, include the tracker once in your root component.
          The tracker records client-side navigation automatically.
        </p>
        <pre className="mt-4 overflow-x-auto rounded-xl bg-rail p-4 font-mono text-xs leading-6 text-rail-text">{nextSnippet}</pre>
      </Card>

      <details className="rounded-2xl border border-border bg-card p-4 text-sm">
        <summary className="cursor-pointer font-bold text-foreground">Versioned production bundle</summary>
        <p className="mt-3 break-all leading-6 text-muted-foreground">
          Use <code className="font-mono text-xs">{versionedTrackerUrl}</code> for immutable caching.
        </p>
      </details>
    </div>
  );
}
