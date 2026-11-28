"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { getTrackingStatus, type TrackingStatus as TrackingActivity } from "@/lib/api";
import { useProject } from "@/lib/project-context";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import PageHeader from "@/components/ui/PageHeader";
import TextField from "@/components/ui/TextField";

const INGEST_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";
const TRACKER_URL =
  process.env.NEXT_PUBLIC_TRACKER_URL || `${INGEST_URL}/analytics.js`;

type TestKind = "page-view" | "custom-event";
type TestState = "starting" | "waiting" | "received" | "expired";

const TEST_DURATION_MS = 60_000;
const POLL_INTERVAL_MS = 5_000;

const activityTimeFormatter = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "medium",
});

function activityTime(value: string | null | undefined) {
  return value ? <time dateTime={value}>{activityTimeFormatter.format(new Date(value))}</time> : "No activity yet";
}

function TrackingStatus({ trackingId }: { trackingId: string }) {
  const [activity, setActivity] = useState<TrackingActivity | null>(null);
  const [error, setError] = useState(false);
  const [test, setTest] = useState<{ kind: TestKind } | null>(null);
  const [testState, setTestState] = useState<TestState>("starting");

  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let baseline: string | null | undefined;
    const deadlineTimer = test ? setTimeout(() => {
      controller.abort();
      clearTimeout(timer);
      if (baseline === undefined) setError(true);
      setTestState("expired");
    }, TEST_DURATION_MS) : undefined;

    async function check() {
      try {
        const result = await getTrackingStatus(trackingId, controller.signal);
        if (controller.signal.aborted) return;
        setActivity(result);
        setError(false);

        if (result.enabled === false) {
          clearTimeout(deadlineTimer);
          return;
        }
        if (test) {
          const latest = (test.kind === "page-view" ? result.last_page_view_at : result.last_custom_event_at) ?? null;
          if (baseline === undefined) {
            baseline = latest;
            setTestState("waiting");
          } else if (latest && latest !== baseline) {
            clearTimeout(deadlineTimer);
            setTestState("received");
            return;
          }
        } else if (result.has_page_views) {
          return;
        }
      } catch {
        if (controller.signal.aborted) return;
        setError(true);
      }

      timer = setTimeout(check, POLL_INTERVAL_MS);
    }

    void check();
    return () => {
      controller.abort();
      clearTimeout(timer);
      clearTimeout(deadlineTimer);
    };
  }, [trackingId, test]);

  const disabled = activity?.enabled === false;
  const testRunning = !disabled && test !== null && (testState === "starting" || testState === "waiting");
  const testLabel = test?.kind === "custom-event" ? "custom event" : "page view";

  let status = "Checking for page views.";
  if (disabled) {
    status = "Tracking is disabled. Edit this project in Projects and enable it before testing.";
  } else if (error) {
    status = testState === "expired" && test
      ? "Couldn’t finish the check. Start a new test to retry."
      : "Couldn’t check tracking activity. Retrying shortly.";
  } else if (test) {
    switch (testState) {
      case "starting":
        status = "Starting the test.";
        break;
      case "waiting":
        status = test.kind === "custom-event"
          ? "Waiting for a new custom event. Perform the action that calls the tracker on your site."
          : "Waiting for a new page view. Open or reload a page on your site.";
        break;
      case "received":
        status = test.kind === "custom-event" ? "Custom event received for this project." : "Page view received for this project.";
        break;
      case "expired":
        status = `No new ${testLabel} arrived during the test. Check the setup steps below, then try again.`;
        break;
    }
  } else if (activity) {
    status = activity.has_page_views
      ? "Page view received. Tracking is working for this project."
      : "Waiting for a page view. Open your site with the tracker installed.";
  }

  function startTest(kind: TestKind) {
    setError(false);
    setTestState("starting");
    setTest({ kind });
  }

  return (
    <div className="mt-4 space-y-4">
      <p role="status" aria-label="Tracking diagnostics" className="rounded-lg bg-secondary p-3 text-sm font-semibold text-foreground">
        {status}
      </p>
      {activity?.has_page_views && (
        <Link className="inline-block rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground" href={`/?project=${encodeURIComponent(trackingId)}`}>View your first report</Link>
      )}
      {activity && (
        <dl className="space-y-2 text-sm">
          <div>
            <dt className="font-semibold">Last page view received</dt>
            <dd className="text-muted-foreground">{activityTime(activity.last_page_view_at)}</dd>
          </div>
          <div>
            <dt className="font-semibold">Last custom event received</dt>
            <dd className="text-muted-foreground">{activityTime(activity.last_custom_event_at)}</dd>
          </div>
        </dl>
      )}
      {disabled ? (
        <Link className="text-sm font-bold text-primary underline" href="/projects">Open Projects</Link>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" fullWidth={false} disabled={testRunning} onClick={() => startTest("page-view")}>
            Test page view
          </Button>
          <Button type="button" variant="outline" size="sm" fullWidth={false} disabled={testRunning} onClick={() => startTest("custom-event")}>
            Test custom event
          </Button>
        </div>
      )}
      <details open={testState === "expired" || undefined} className="text-sm text-muted-foreground">
        <summary className="cursor-pointer font-semibold text-foreground">Troubleshoot tracking</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>Confirm the published snippet uses this project’s tracking ID.</li>
          <li>If the project restricts domains, make sure your site’s hostname is allowed.</li>
          <li>Try a browser without a tracker blocker and reload the page.</li>
          <li>For custom events, load a tracked page first, then confirm the action calls <code>window.devpulse.track(&quot;signup_completed&quot;)</code> with your event name.</li>
        </ul>
      </details>
    </div>
  );
}

const EVENT_NAME_PATTERN = /^[a-z][a-z0-9_]{0,63}$/;
const EVENT_NAME_HINT = "Start with a lowercase letter. Use up to 64 lowercase letters, numbers, or underscores.";

function CustomEventSetup() {
  const [eventName, setEventName] = useState("signup_completed");
  const [copyResult, setCopyResult] = useState<{ snippet: string; message: string } | null>(null);
  const valid = EVENT_NAME_PATTERN.test(eventName);
  const snippet = valid ? `window.devpulse.track(${JSON.stringify(eventName)});` : null;

  async function copyEventCall() {
    if (!snippet) return;
    try {
      await navigator.clipboard.writeText(snippet);
      setCopyResult({ snippet, message: "Event call copied." });
    } catch {
      setCopyResult({ snippet, message: "Couldn’t copy automatically. Select the code and copy it manually." });
    }
  }

  return (
    <Card as="section">
      <h2 className="section-heading">Track a custom event</h2>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">
        Add this JavaScript call after the action succeeds and the tracker has loaded.
        Use the same event name when creating a goal.
      </p>
      <div className="mt-4 max-w-md">
        <TextField
          label="Event name"
          value={eventName}
          onChange={(event) => {
            setEventName(event.target.value);
            setCopyResult(null);
          }}
          autoCapitalize="none"
          spellCheck={false}
          hint={EVENT_NAME_HINT}
          error={valid ? null : EVENT_NAME_HINT}
        />
      </div>
      {snippet && (
        <pre className="mt-4 overflow-x-auto rounded-xl bg-rail p-4 font-mono text-xs leading-6 text-rail-text"><code>{snippet}</code></pre>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button type="button" variant="outline" size="sm" fullWidth={false} disabled={!valid} onClick={copyEventCall}>
          Copy event call
        </Button>
        <p role="status" className="text-sm text-muted-foreground">
          {copyResult && copyResult.snippet === snippet && copyResult.message}
        </p>
      </div>
      <p className="mt-3 text-sm text-muted-foreground">
        After publishing, select Test custom event above and perform the action on your site.
      </p>
    </Card>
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

      {selectedProject && <CustomEventSetup key={selectedProject.tracking_id} />}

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
