import Link from "next/link";
import type { ReactNode } from "react";
import Logo from "@/components/ui/Logo";
import ThemeToggle from "@/components/ThemeToggle";

const barHeights = ["18%", "30%", "24%", "46%", "37%", "61%", "48%", "58%", "77%", "68%", "92%"];

export default function AuthShell({ title, subtitle, children, footer }: { title: string; subtitle: string; children: ReactNode; footer: ReactNode }) {
  return (
    <div className="grid min-h-dvh bg-background lg:grid-cols-[minmax(0,1fr)_minmax(0,0.86fr)]">
      <div className="flex min-w-0 flex-col px-5 py-5 sm:px-9 sm:py-7 lg:px-12">
        <header className="flex items-center justify-between gap-4">
          <Link href="/" aria-label="DevPulse home"><Logo /></Link>
          <ThemeToggle />
        </header>
        <div className="my-auto w-full max-w-sm self-center py-12 sm:py-20">
          <h1 className="text-4xl font-extrabold tracking-[-0.075em] text-foreground sm:text-5xl">{title}</h1>
          <p className="mt-3 max-w-sm text-sm leading-6 text-muted-foreground">{subtitle}</p>
          <div className="mt-8">{children}</div>
          {footer && <div className="mt-7 border-t border-border pt-5 text-sm text-muted-foreground">{footer}</div>}
        </div>
      </div>

      <aside className="auth-pattern relative m-3 hidden min-h-[36rem] flex-col justify-between overflow-hidden rounded-[1.5rem] p-[clamp(2rem,5vw,5rem)] text-rail-text lg:flex">
        <div className="relative z-10 max-w-md">
          <p className="text-sm font-semibold text-signal">Privacy-conscious web analytics</p>
          <h2 className="mt-5 max-w-[11ch] text-[clamp(2.75rem,5.4vw,6rem)] leading-[0.94] font-extrabold tracking-[-0.085em]">
            See how people use your site.
          </h2>
        </div>
        <div aria-hidden="true" className="auth-pattern-grid absolute inset-0" />
        <div aria-hidden="true" className="relative mt-10 flex h-[min(32vh,20rem)] items-end gap-[3%] border-b border-signal/40">
          {barHeights.map((height, index) => (
            <span key={height} className="min-w-0 flex-1 rounded-t-md bg-signal/45 last:bg-signal" style={{ height, opacity: 0.38 + index * 0.06 }} />
          ))}
        </div>
      </aside>
    </div>
  );
}
