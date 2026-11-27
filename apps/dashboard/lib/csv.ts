export function toCSV<T>(columns: { label: string; value: (row: T) => string | number }[], rows: T[]): string {
  const escape = (cell: string | number): string => {
    // Spreadsheet importers can ignore leading spaces and controls before a formula.
    const text = typeof cell === "string" && /^[\s\p{Cc}\p{Cf}]*[=+\-@＝＋－＠\t\r\n]/u.test(cell)
      ? `'${cell}`
      : String(cell);
    return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const header = columns.map((column) => escape(column.label)).join(",");
  const lines = rows.map((row) => columns.map((column) => escape(column.value(row))).join(","));
  return [header, ...lines].join("\n");
}

export function reportCSVFilename(
  report: string,
  projectName: string | undefined,
  range?: number | { start: string; end: string },
): string {
  const project = projectName?.normalize("NFKC").trim().toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "");
  const boundedProject = project ? Array.from(project).slice(0, 40).join("").replace(/-$/, "") : "";
  const dateLabel = typeof range === "number"
    ? `last-${range}-days`
    : range && `${range.start}_to_${range.end}`;
  return [report, boundedProject || (projectName ? "project" : ""), dateLabel].filter(Boolean).join("_");
}

export function downloadCSV(filename: string, csv: string): void {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename.endsWith(".csv") ? filename : `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
