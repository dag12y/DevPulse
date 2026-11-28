import Button from "@/components/ui/Button";
import TextField from "@/components/ui/TextField";
import { getCountryName } from "@/lib/countries";
import { DATE_RANGES, isValidCustomRange } from "@/lib/project-context";
import { readReportFilters } from "@/lib/report-filters";
import type { SavedReport } from "./api";

const reportTypes = {
  "/": "Overview",
  "/traffic": "Traffic",
  "/pages": "Pages",
  "/sources": "Sources",
  "/countries": "Countries",
  "/devices": "Devices",
  "/goals": "Goals",
  "/funnels": "Funnels",
  "/realtime": "Real-time",
} as const;

type ReportPath = keyof typeof reportTypes;
export type ReportType = ReportPath | "all";

function readReportDetails(href: string) {
  const separator = href.indexOf("?");
  const path = separator === -1 ? href : href.slice(0, separator);
  const query = separator === -1 ? "" : href.slice(separator + 1);
  const type = Object.hasOwn(reportTypes, path) ? reportTypes[path as ReportPath] : "Report";
  const params = new URLSearchParams(query);
  const start = params.get("start");
  const end = params.get("end");
  const customRange = start && end ? { start, end } : null;
  const preset = DATE_RANGES.find(({ days }) => String(days) === params.get("days"));
  const { campaign, country, device } = readReportFilters(params);
  const details: string[] = [type];

  if (path !== "/realtime") {
    if (isValidCustomRange(customRange)) details.push(`${customRange.start} to ${customRange.end}`);
    else if (preset) details.push(preset.label);
  }
  if (campaign) details.push(`Campaign: ${campaign}`);
  if (country) details.push(`Country: ${getCountryName(country)}`);
  if (device) details.push(`Device: ${device[0].toUpperCase()}${device.slice(1)}`);

  return { path, details };
}

export function filterSavedReports(reports: SavedReport[], search: string, reportType: ReportType) {
  const query = search.trim().toLowerCase();
  return reports.filter(({ name, href }) => {
    const { path, details } = readReportDetails(href);
    return (reportType === "all" || path === reportType)
      && (!query || [name, ...details].some((value) => value.toLowerCase().includes(query)));
  });
}

interface ReportLibraryFiltersProps {
  search: string;
  onSearchChange: (value: string) => void;
  reportType: ReportType;
  onReportTypeChange: (value: ReportType) => void;
}

export function ReportLibraryFilters({
  search, onSearchChange, reportType, onReportTypeChange,
}: ReportLibraryFiltersProps) {
  const isFiltered = search.trim() !== "" || reportType !== "all";
  return (
    <div role="search" aria-label="Saved reports" className="flex flex-wrap items-end gap-3">
      <div className="w-full min-w-0 sm:max-w-sm">
        <TextField
          type="search"
          label="Search saved reports"
          placeholder="Name, report type, or filter"
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
        />
      </div>
      <label className="block">
        <span className="mb-1.5 block text-sm font-bold text-foreground">Report type</span>
        <select
          className="rounded-lg border border-border bg-input px-3.5 py-2.5 text-sm text-foreground focus:border-ring"
          value={reportType}
          onChange={(event) => onReportTypeChange(event.target.value as ReportType)}
        >
          <option value="all">All report types</option>
          {Object.entries(reportTypes).map(([path, label]) => <option key={path} value={path}>{label}</option>)}
        </select>
      </label>
      {isFiltered && (
        <Button type="button" variant="ghost" fullWidth={false} onClick={() => {
          onSearchChange("");
          onReportTypeChange("all");
        }}>
          Clear filters
        </Button>
      )}
    </div>
  );
}

export function ReportDetails({ href }: { href: string }) {
  const { details } = readReportDetails(href);
  return (
    <p className="mt-1 text-sm break-words text-muted-foreground">
      {details.join(" · ")}
    </p>
  );
}
