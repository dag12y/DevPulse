"use client";

import ReportHeader from "@/components/ReportHeader";
import Card from "@/components/ui/Card";

function SkeletonBlock({ className }: { className: string }) {
  return <div aria-hidden="true" className={`animate-pulse rounded-lg bg-muted ${className}`} />;
}

export function ReportLoading({ title, variant = "table", showFilters = false }: { title: string; variant?: "cards" | "chart" | "table"; showFilters?: boolean }) {
  return (
    <div className="page-content space-y-7">
      <ReportHeader title={title} showFilters={showFilters} />
      <div role="status" aria-busy="true" aria-label={`Loading ${title}`} className="space-y-4">
        <span className="sr-only">Loading {title}…</span>
        {variant === "cards" && (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            {[0, 1, 2, 3, 4].map((index) => (
              <Card key={index} className="space-y-2 p-4">
                <SkeletonBlock className="h-4 w-24" />
                <SkeletonBlock className="h-8 w-20" />
                <SkeletonBlock className="h-3 w-32" />
              </Card>
            ))}
          </div>
        )}
        {variant === "chart" && (
          <Card className="p-4">
            <SkeletonBlock className="h-4 w-32 mb-4" />
            <div className="flex h-48 items-end gap-1">
              {[70, 45, 90, 60, 80, 55, 100, 65, 75, 50, 85, 40].map((height, index) => (
                <div key={index} aria-hidden="true" className="flex-1 animate-pulse rounded-t-md bg-muted" style={{ height: `${height}%` }} />
              ))}
            </div>
            <span className="sr-only">Chart data is loading</span>
          </Card>
        )}
        {(variant === "table" || variant === "cards" || variant === "chart") && (
          <Card className="space-y-2 p-4">
            {[0, 1, 2, 3, 4].map((index) => (
              <SkeletonBlock key={index} className="h-6 w-full" />
            ))}
          </Card>
        )}
      </div>
    </div>
  );
}

export function ErrorState({ title, message, onRetry, showFilters = false }: { title: string; message: string; onRetry: () => void; showFilters?: boolean }) {
  return (
    <div className="page-content space-y-7">
      <ReportHeader title={title} showFilters={showFilters} />
      <Card as="div" role="alert" className="border-red-200 bg-red-50/60 p-4 text-red-800 dark:border-red-800/60 dark:bg-red-950/40 dark:text-red-200">
        <p className="font-semibold">Failed to load {title.toLowerCase()}</p>
        <p className="text-sm mt-1">{message}</p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-3 rounded-lg border border-red-300 px-3 py-1.5 text-sm font-semibold hover:bg-red-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 dark:border-red-700 dark:hover:bg-red-900/60"
        >
          Retry
        </button>
      </Card>
    </div>
  );
}
