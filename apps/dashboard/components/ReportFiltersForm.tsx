"use client";

import type { FormEvent } from "react";
import { FALLBACK_NAMES } from "@/lib/country-names";
import {
  EMPTY_REPORT_FILTERS,
  readReportFilters,
  REPORT_DEVICES,
  writeReportFilters,
  type ReportFilters,
} from "@/lib/report-filters";

const countries = Object.entries(FALLBACK_NAMES).sort(([, left], [, right]) => left.localeCompare(right, "en"));

const fieldClass = "rounded-lg border border-border bg-card px-3 py-2 text-sm font-normal text-foreground";

export default function ReportFiltersForm({
  filters,
  onApply,
}: {
  filters: ReportFilters;
  onApply: (filters: ReportFilters) => void;
}) {
  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const params = new URLSearchParams();
    for (const key of ["campaign", "country", "device"]) {
      params.set(key, String(fields.get(key) ?? ""));
    }
    onApply(readReportFilters(params));
  }

  const applied = writeReportFilters(new URLSearchParams(), filters).toString();
  return (
    <form key={applied} onSubmit={apply} aria-label="Report filters" className="flex flex-wrap items-end gap-3">
      <label className="grid gap-1 text-xs font-medium text-muted-foreground">
        Campaign
        <input name="campaign" defaultValue={filters.campaign} maxLength={256} placeholder="UTM campaign" className={fieldClass} />
      </label>
      <label className="grid gap-1 text-xs font-medium text-muted-foreground">
        Country
        <select name="country" defaultValue={filters.country} className={`${fieldClass} max-w-48`}>
          <option value="">All countries</option>
          {filters.country && !Object.hasOwn(FALLBACK_NAMES, filters.country) && (
            <option value={filters.country}>{filters.country}</option>
          )}
          {countries.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
        </select>
      </label>
      <label className="grid gap-1 text-xs font-medium text-muted-foreground">
        Device
        <select name="device" defaultValue={filters.device} className={fieldClass}>
          <option value="">All devices</option>
          {REPORT_DEVICES.map((device) => (
            <option key={device} value={device}>{device[0].toUpperCase() + device.slice(1)}</option>
          ))}
        </select>
      </label>
      <button type="submit" className={fieldClass}>Apply filters</button>
      {applied && (
        <button type="button" className={fieldClass} onClick={() => onApply(EMPTY_REPORT_FILTERS)}>
          Clear filters
        </button>
      )}
    </form>
  );
}
