import type { ReactNode } from "react";

type BadgeTone = "neutral" | "success" | "accent" | "danger";

const tones: Record<BadgeTone, string> = {
  neutral: "bg-secondary text-muted-foreground bg-secondary text-muted-foreground",
  success: "bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300",
  accent: "bg-accent text-accent-foreground ring-ring/25",
  danger: "bg-red-50 text-red-700 ring-red-600/20 dark:bg-red-500/10 dark:text-red-300",
};

export default function Badge({ tone = "neutral", children }: { tone?: BadgeTone; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${tones[tone]}`}>
      {children}
    </span>
  );
}
