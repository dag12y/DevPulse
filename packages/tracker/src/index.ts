import { configFromScript } from "./config";
import { createUUID, getSessionID, getVisitorID } from "./identity";
import { createPageView } from "./pageview";
import { sendEvent } from "./transport";
import { TRACKER_VERSION, type Tracker, type TrackerConfig } from "./types";

const eventNamePattern = /^[a-z][a-z0-9_]{0,63}$/;

export function isDNTEnabled(window = globalThis.window): boolean {
  try {
    const nav = window.navigator as unknown as { doNotTrack?: string; globalPrivacyControl?: boolean } | undefined;
    const win = window as unknown as { doNotTrack?: string } | undefined;
    if (nav?.globalPrivacyControl === true) return true;
    if (nav?.doNotTrack === "1" || nav?.doNotTrack === "yes") return true;
    if (win?.doNotTrack === "1") return true;
    return false;
  } catch {
    return false;
  }
}

export function createTracker(config: TrackerConfig, document = globalThis.document, window = globalThis.window): Tracker {
  if (config.respectDNT && isDNTEnabled(window)) {
    return { trackPageView: () => {}, track: () => {} };
  }

  let lastURL = currentURL(window.location);
  let hasTrackedPageView = false;
  let lastTimestamp = -Infinity;
  const orderedTimestamp = (timestamp: number) => {
    lastTimestamp = Math.max(timestamp, lastTimestamp + 1);
    return new Date(lastTimestamp).toISOString();
  };
  const trackPageView = () => {
    try {
      const event = createPageView(config, document, window.location, window.navigator, window.screen, safeStorage(window), {
        width: window.innerWidth,
        height: window.innerHeight,
      });
      event.timestamp = orderedTimestamp(Date.parse(event.timestamp));
      sendEvent(config.endpoint, event, window.navigator);
      hasTrackedPageView = true;
    } catch {
      // Tracking must never affect the host application.
    }
  };
  const track = (name: string) => {
    if (typeof name !== "string" || !eventNamePattern.test(name)) return;
    try {
      if (!hasTrackedPageView) trackPageView();
      sendEvent(config.endpoint, {
        event_id: createUUID(),
        type: "custom_event",
        name,
        project_id: config.projectId,
        visitor_id: getVisitorID(document),
        session_id: getSessionID(safeStorage(window)),
        timestamp: orderedTimestamp(Date.now()),
        sdk_version: TRACKER_VERSION,
        page: { path: (window.location.pathname || "/").slice(0, 1024) },
      }, window.navigator);
    } catch {
      // Tracking must never affect the host application.
    }
  };
  const trackNavigation = () => {
    const nextURL = currentURL(window.location);
    if (nextURL === lastURL) return;
    lastURL = nextURL;
    trackPageView();
  };
  for (const method of ["pushState", "replaceState"] as const) {
    const original = window.history[method];
    window.history[method] = function (...args) {
      const result = original.apply(this, args);
      trackNavigation();
      return result;
    };
  }
  window.addEventListener("popstate", trackNavigation);
  window.setTimeout(() => {
    if (!hasTrackedPageView) trackPageView();
  }, 0);
  return { trackPageView, track };
}

function currentURL(location: Location): string {
  const url = new URL(location.href);
  url.hash = "";
  return url.toString();
}

function safeStorage(window: Window): Storage | undefined {
  try { return window.sessionStorage; } catch { return undefined; }
}

if (typeof document !== "undefined" && typeof window !== "undefined") {
  const config = configFromScript(document);
  if (config) window.devpulse = createTracker(config);
}
