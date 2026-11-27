export const REPORT_DEVICES = ["desktop", "mobile", "tablet", "unknown"] as const;

export interface ReportFilters {
  campaign: string;
  country: string;
  device: string;
}

export const EMPTY_REPORT_FILTERS: ReportFilters = { campaign: "", country: "", device: "" };

export function readReportFilters(params: URLSearchParams): ReportFilters {
  const campaign = params.get("campaign")?.trim() ?? "";
  const country = params.get("country")?.trim().toUpperCase() ?? "";
  const device = params.get("device") ?? "";
  return {
    campaign: Array.from(campaign).length <= 256 && !campaign.includes("\0") ? campaign : "",
    country: /^[A-Z]{2}$/.test(country) ? country : "",
    device: REPORT_DEVICES.some((type) => type === device) ? device : "",
  };
}

export function writeReportFilters(params: URLSearchParams, filters: ReportFilters): URLSearchParams {
  for (const key of ["campaign", "country", "device"] as const) {
    if (filters[key]) params.set(key, filters[key]);
    else params.delete(key);
  }
  return params;
}
