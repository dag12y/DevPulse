"use client";

import { useId, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { TrafficData } from "@/lib/api";
import Card from "@/components/ui/Card";

const metrics = {
  page_views: { label: "Page views", color: "var(--chart-views)" },
  visitors: { label: "Visitors", color: "var(--chart-visitors)" },
} as const;

type Metric = keyof typeof metrics;
const metricKeys = ["page_views", "visitors"] as const;
const axisNumber = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
const axisDate = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", timeZone: "UTC" });

function niceCeil(value: number): number {
  if (value <= 4) return 4;
  const magnitude = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 2.5, 5, 10].find((candidate) => value <= candidate * magnitude) ?? 10;
  return step * magnitude;
}

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : axisDate.format(date);
}

function ticksFor(length: number): number[] {
  const count = Math.min(5, length);
  if (count <= 1) return [0];
  return Array.from({ length: count }, (_, index) => Math.round(index * (length - 1) / (count - 1)));
}

export default function TrafficChart({ data, days, tall = false }: { data: TrafficData[]; days: number; tall?: boolean }) {
  const [metric, setMetric] = useState<Metric>("page_views");
  const [position, setPosition] = useState<number | null>(null);
  const fillId = useId();
  const active = metrics[metric];

  if (data.length === 0) {
    return (
      <Card as="figure" className="min-h-[18rem]">
        <h2 className="section-heading">Traffic trend</h2>
        <p className="mt-3 text-sm text-muted-foreground">No traffic in this range yet.</p>
      </Card>
    );
  }

  const last = data.length - 1;
  const peak = Math.max(...data.map((point) => point[metric]), 0);
  const ceiling = niceCeil(peak);
  const xAt = (index: number) => last === 0 ? 50 : index / last * 100;
  const yAt = (index: number) => 100 - (data[index][metric] / ceiling) * 100;
  const index = Math.min(position ?? last, last);
  const point = data[index];
  const x = xAt(index);
  const y = yAt(index);
  const coordinates = data.map((_, i) => `${xAt(i)},${yAt(i)}`);
  const line = last === 0 ? `M 0,${y} L 100,${y}` : `M ${coordinates.join(" L ")}`;
  const detail = `${point.date} · ${point[metric].toLocaleString()} ${active.label.toLowerCase()}`;

  const inspect = (event: PointerEvent<HTMLDivElement>) => {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    const fraction = Math.max(0, Math.min(1, (event.clientX - left) / width));
    setPosition(Math.round(fraction * last));
  };

  const step = (event: KeyboardEvent<HTMLDivElement>) => {
    let next: number;
    switch (event.key) {
      case "ArrowRight":
      case "ArrowUp":
        next = index + 1;
        break;
      case "ArrowLeft":
      case "ArrowDown":
        next = index - 1;
        break;
      case "Home":
        next = 0;
        break;
      case "End":
        next = last;
        break;
      default:
        return;
    }
    event.preventDefault();
    setPosition(Math.max(0, Math.min(last, next)));
  };

  return (
    <Card as="figure" className="min-w-0">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <div>
          <h2 className="section-heading">Traffic trend</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">Activity across {days} {days === 1 ? "day" : "days"}</p>
        </div>
        <div role="group" aria-label="Chart metric" className="flex rounded-lg bg-secondary p-0.5">
          {metricKeys.map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={metric === key}
              onClick={() => setMetric(key)}
              className={`rounded-md px-2.5 py-1.5 text-xs font-extrabold transition-colors ${
                metric === key ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {metrics[key].label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-7 grid grid-cols-[2rem_minmax(0,1fr)] gap-x-2 gap-y-2">
        <div aria-hidden="true" className="flex flex-col justify-between text-right text-[10px] font-bold text-muted-foreground tabular-nums">
          {[1, 0.75, 0.5, 0.25, 0].map((fraction) => <span key={fraction}>{axisNumber.format(fraction * ceiling)}</span>)}
        </div>
        <div
          role="slider"
          aria-label="Inspect traffic by date"
          aria-valuemin={0}
          aria-valuemax={last}
          aria-valuenow={index}
          aria-valuetext={detail}
          tabIndex={0}
          onPointerMove={inspect}
          onPointerDown={inspect}
          onPointerLeave={() => setPosition(null)}
          onKeyDown={step}
          className={`relative cursor-crosshair rounded-sm border-b border-border ${tall ? "h-52 sm:h-64" : "h-44 sm:h-56"}`}
        >
          {[0, 25, 50, 75].map((top) => (
            <div key={top} aria-hidden="true" className="absolute inset-x-0 border-t border-dashed border-border" style={{ top: `${top}%` }} />
          ))}
          <svg aria-hidden="true" className="absolute inset-0 size-full overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none">
            <defs>
              <linearGradient id={fillId} x2="0" y2="1">
                <stop offset="0%" stopColor={active.color} stopOpacity={0.29} />
                <stop offset="100%" stopColor={active.color} stopOpacity={0.025} />
              </linearGradient>
            </defs>
            <path d={`${line} L 100,100 L 0,100 Z`} fill={`url(#${fillId})`} />
            <path d={line} fill="none" stroke={active.color} strokeWidth="2.25" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          </svg>
          {position !== null && (
            <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 w-px border-l border-dashed border-primary/50" style={{ left: `${x}%` }}>
              <span className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-card" style={{ top: `${y}%`, background: active.color }} />
            </div>
          )}
        </div>
        <div aria-hidden="true" className="col-start-2 flex justify-between gap-1 text-[10px] font-bold text-muted-foreground sm:text-xs">
          {ticksFor(data.length).map((tick) => <span key={tick}>{formatDate(data[tick].date)}</span>)}
        </div>
      </div>
      <figcaption className="mt-5 border-t border-border pt-3 text-xs font-semibold text-muted-foreground tabular-nums">
        {detail}
      </figcaption>
    </Card>
  );
}
