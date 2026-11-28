"use client";

import { useMemo, useState, type ReactNode } from "react";
import { downloadCSV, reportCSVFilename, toCSV } from "@/lib/csv";
import { useProject } from "@/lib/project-context";
import Card from "@/components/ui/Card";

export interface ReportColumn<T> {
  key: string;
  label: string;
  numeric?: boolean;
  value: (row: T) => string | number;
  render?: (row: T) => ReactNode;
}

interface ReportTableProps<T> {
  title?: string;
  rows: T[];
  columns: ReportColumn<T>[];
  rowKey: (row: T) => string;
  searchPlaceholder: string;
  csvFilename: string;
  includeDateRange?: boolean;
  emptyMessage: string;
  defaultSortKey?: string;
  pageSize?: number;
}

type SortDirection = "asc" | "desc";

const PAGE_SIZE_DEFAULT = 15;

export default function ReportTable<T>({
  title,
  rows,
  columns,
  rowKey,
  searchPlaceholder,
  csvFilename,
  includeDateRange = true,
  emptyMessage,
  defaultSortKey,
  pageSize = PAGE_SIZE_DEFAULT,
}: ReportTableProps<T>) {
  const { selectedProject, customRange, presetDays } = useProject();
  const exportFilename = reportCSVFilename(
    csvFilename,
    selectedProject?.name,
    includeDateRange ? customRange ?? presetDays : undefined,
  );
  const [query, setQuery] = useState("");
  const [sortKey, setSortKey] = useState<string | null>(defaultSortKey ?? null);
  const [sortDirection, setSortDirection] = useState<SortDirection>("desc");
  const [page, setPage] = useState(0);

  const toggleSort = (key: string) => {
    setPage(0);
    if (sortKey !== key) {
      setSortKey(key);
      setSortDirection("desc");
      return;
    }
    setSortDirection((direction) => (direction === "desc" ? "asc" : "desc"));
  };

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return rows;
    return rows.filter((row) =>
      columns.some((column) => String(column.value(row)).toLowerCase().includes(needle)),
    );
  }, [rows, columns, query]);

  const sorted = useMemo(() => {
    if (!sortKey) return filtered;
    const column = columns.find((candidate) => candidate.key === sortKey);
    if (!column) return filtered;
    const direction = sortDirection === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      const left = column.value(a);
      const right = column.value(b);
      if (typeof left === "number" && typeof right === "number") return (left - right) * direction;
      return String(left).localeCompare(String(right)) * direction;
    });
  }, [filtered, columns, sortKey, sortDirection]);

  const pageCount = Math.max(1, Math.ceil(sorted.length / pageSize));
  const safePage = Math.min(page, pageCount - 1);
  const visible = sorted.slice(safePage * pageSize, safePage * pageSize + pageSize);

  const sortIndicator = (key: string): string => {
    if (sortKey !== key) return "";
    return sortDirection === "desc" ? " ▼" : " ▲";
  };

  return (
    <Card>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        {title && <h2 className="section-heading">{title}</h2>}
        <div className={`flex min-w-0 basis-full flex-wrap items-center gap-2 sm:basis-auto ${title ? "" : "flex-1"}`}>
          <label className="sr-only" htmlFor={`${csvFilename}-search`}>
            {searchPlaceholder}
          </label>
          <input
            id={`${csvFilename}-search`}
            type="search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setPage(0);
            }}
            placeholder={searchPlaceholder}
            className="min-w-36 flex-1 rounded-lg border border-border bg-input px-3 py-2 text-sm transition placeholder:text-muted-foreground/80 focus:border-ring"
          />
          <button
            type="button"
            onClick={() => downloadCSV(exportFilename, toCSV(columns, sorted))}
            disabled={sorted.length === 0}
            className="rounded-lg border border-border px-3 py-2 text-sm font-medium text-foreground hover:bg-secondary disabled:opacity-50"
          >
            Export CSV
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-secondary/60 text-left text-xs font-semibold text-muted-foreground">
              {columns.map((column) => (
                <th
                  key={column.key}
                  aria-sort={
                    sortKey === column.key
                      ? sortDirection === "desc"
                        ? "descending"
                        : "ascending"
                      : "none"
                  }
                  className={`px-3 py-2.5 first:rounded-l-md last:rounded-r-md ${column.numeric ? "text-right" : ""}`}
                >
                  <button
                    type="button"
                    onClick={() => toggleSort(column.key)}
                    aria-label={`Sort by ${column.label}`}
                    className="rounded hover:text-foreground"
                  >
                    {column.label}
                    <span aria-hidden="true">{sortIndicator(column.key)}</span>
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.map((row) => (
              <tr key={rowKey(row)} className="border-b border-border transition-colors last:border-0 hover:bg-input">
                {columns.map((column) => (
                  <td
                    key={column.key}
                    className={`px-3 py-4 ${column.numeric ? "text-right text-muted-foreground tabular-nums" : "font-semibold text-foreground"}`}
                  >
                    {column.render ? column.render(row) : formatCell(column.value(row))}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {sorted.length === 0 && (
        <p className="py-6 text-center text-sm text-muted-foreground">{query ? `No matches for “${query}”.` : emptyMessage}</p>
      )}

      {pageCount > 1 && (
        <nav aria-label="Table pages" className="mt-3 flex items-center justify-between text-sm">
          <p className="text-muted-foreground">
            Page {safePage + 1} of {pageCount} · {sorted.length} rows
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setPage((current) => Math.max(0, current - 1))}
              disabled={safePage === 0}
              className="rounded-lg border border-border px-3 py-1.5 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              Previous
            </button>
            <button
              type="button"
              onClick={() => setPage((current) => Math.min(pageCount - 1, current + 1))}
              disabled={safePage >= pageCount - 1}
              className="rounded-lg border border-border px-3 py-1.5 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              Next
            </button>
          </div>
        </nav>
      )}
    </Card>
  );
}

function formatCell(value: string | number): string {
  return typeof value === "number" ? value.toLocaleString() : value;
}
