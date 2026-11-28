"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, type ReactNode } from "react";
import ThemeToggle from "@/components/ThemeToggle";
import Logo from "@/components/ui/Logo";
import { useAuth } from "@/lib/auth-context";

type NavItem = { href: string; label: string; icon: ReactNode };

const reportNavItems: NavItem[] = [
  {
    href: "/",
    label: "Overview",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-4 w-4 shrink-0">
        <rect x="3" y="3" width="7" height="9" rx="1.5" />
        <rect x="14" y="3" width="7" height="5" rx="1.5" />
        <rect x="14" y="12" width="7" height="9" rx="1.5" />
        <rect x="3" y="16" width="7" height="5" rx="1.5" />
      </svg>
    ),
  },
  {
    href: "/traffic",
    label: "Traffic",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" className="h-4 w-4 shrink-0">
        <path d="M3 3v16a2 2 0 0 0 2 2h16" />
        <path d="M7 14l4-4 3 3 5-6" />
      </svg>
    ),
  },
  {
    href: "/pages",
    label: "Pages",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-4 w-4 shrink-0">
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
        <path d="M14 2v6h6M9 13h6M9 17h6" />
      </svg>
    ),
  },
  {
    href: "/sources",
    label: "Sources",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-4 w-4 shrink-0">
        <circle cx="12" cy="12" r="10" />
        <path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
      </svg>
    ),
  },
  {
    href: "/countries",
    label: "Countries",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-4 w-4 shrink-0">
        <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0z" />
        <circle cx="12" cy="10" r="3" />
      </svg>
    ),
  },
  {
    href: "/devices",
    label: "Devices",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-4 w-4 shrink-0">
        <rect x="2" y="3" width="14" height="12" rx="2" />
        <path d="M6 21h6M9 15v6M16 8l5 2-5 2 2-2z" />
      </svg>
    ),
  },
  {
    href: "/goals",
    label: "Goals",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-4 w-4 shrink-0">
        <circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1" />
      </svg>
    ),
  },
  {
    href: "/realtime",
    label: "Real-time",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" className="h-4 w-4 shrink-0">
        <circle cx="12" cy="12" r="2" />
        <path d="M7.5 7.5a6.4 6.4 0 0 0 0 9M16.5 7.5a6.4 6.4 0 0 1 0 9M4.9 4.9a10.5 10.5 0 0 0 0 14.2M19.1 4.9a10.5 10.5 0 0 1 0 14.2" />
      </svg>
    ),
  },
  {
    href: "/funnels",
    label: "Funnels",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-4 w-4 shrink-0">
        <path d="M3 4h18l-7 8v6l-4 2v-8L3 4z" />
      </svg>
    ),
  },
  {
    href: "/saved-reports",
    label: "Saved reports",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-4 w-4 shrink-0">
        <path d="M6 4h12v17l-6-4-6 4z" />
      </svg>
    ),
  },
];

const workspaceNavItems: NavItem[] = [
  {
    href: "/projects",
    label: "Projects",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-4 w-4 shrink-0">
        <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
      </svg>
    ),
  },
  {
    href: "/install",
    label: "Install",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-4 w-4 shrink-0">
        <path d="M8 9l-4 3 4 3M16 9l4 3-4 3M13 5l-2 14" />
      </svg>
    ),
  },
  {
    href: "/settings",
    label: "Settings",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-4 w-4 shrink-0">
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.09a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.09a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.09a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
      </svg>
    ),
  },
];

const navGroups = [
  { label: "Reports", items: reportNavItems },
  { label: "Workspace", items: workspaceNavItems },
];

function NavLinks({ pathname, onNavigate }: { pathname: string; onNavigate?: () => void }) {
  return (
    <nav aria-label="Analytics reports" className="flex-1 space-y-6">
      {navGroups.map((group) => (
        <div key={group.label}>
          <p className="mb-2 px-3 text-xs font-semibold tracking-[0.08em] text-rail-muted uppercase">{group.label}</p>
          <ul className="space-y-0.5">
            {group.items.map((item) => {
              const isActive = pathname === item.href;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={isActive ? "page" : undefined}
                    onClick={onNavigate}
                    className={`flex min-h-10 items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-signal ${
                      isActive ? "bg-accent text-accent-foreground shadow-sm" : "text-rail-muted hover:bg-secondary hover:text-rail-text"
                    }`}
                  >
                    {item.icon}
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function AccountSection({ onNavigate }: { onNavigate?: () => void }) {
  const { user, loading, usingEnvKey, logout } = useAuth();

  if (loading) return null;
  if (!user) {
    return usingEnvKey ? <p className="px-2 text-xs text-rail-muted">API key session</p> : (
      <Link className="block rounded-lg bg-signal px-3 py-2 text-center text-sm font-bold text-[#22351c]" href="/login">Sign in</Link>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <Link
        href="/account"
        onClick={onNavigate}
        className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg px-1 py-1 text-rail-text focus-visible:outline-signal"
        title={user.email}
      >
        <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-lg bg-accent text-xs font-extrabold text-signal">
          {user.email.slice(0, 2).toUpperCase()}
        </span>
        <span className="min-w-0">
          <span className="block truncate text-xs font-bold">{user.email}</span>
          <span className="mt-0.5 block text-[11px] text-rail-muted">Account</span>
        </span>
      </Link>
      <button
        type="button"
        onClick={() => void logout()}
        aria-label="Sign out"
        title="Sign out"
        className="grid size-8 shrink-0 place-items-center rounded-md text-rail-muted transition hover:bg-secondary hover:text-rail-text focus-visible:outline-signal"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="size-4">
          <path d="M11 4H5v16h6m4-12 4 4-4 4m4-4H9" />
        </svg>
      </button>
    </div>
  );
}

export default function Sidebar() {
  const pathname = usePathname();
  const drawer = useRef<HTMLDialogElement>(null);
  const close = () => drawer.current?.close();

  return (
    <>
      <div className="flex items-center justify-between gap-3 border-b border-rail-border bg-rail px-4 py-3 text-rail-text md:hidden">
        <Link href="/" aria-label="DevPulse home"><Logo /></Link>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <button
            type="button"
            onClick={() => drawer.current?.showModal()}
            aria-haspopup="dialog"
            aria-controls="mobile-nav"
            aria-label="Open navigation"
            className="rounded-lg border border-rail-border px-3 py-1.5 text-sm font-bold text-rail-text focus-visible:outline-signal"
          >
            Menu
          </button>
        </div>
      </div>

      <dialog
        ref={drawer}
        id="mobile-nav"
        aria-label="Site navigation"
        className="m-0 h-dvh max-h-none w-[min(18rem,92vw)] max-w-none overflow-y-auto bg-rail p-0 text-rail-text backdrop:bg-black/55"
      >
        <div className="flex min-h-full flex-col gap-6 p-4">
          <div className="flex items-center justify-between gap-2">
            <Link href="/" aria-label="DevPulse home" onClick={close}><Logo /></Link>
            <button type="button" onClick={close} className="rounded-lg border border-rail-border px-2.5 py-1.5 text-xs font-bold text-rail-text focus-visible:outline-signal">Close</button>
          </div>
          <NavLinks pathname={pathname} onNavigate={close} />
          <div className="border-t border-rail-border pt-3"><AccountSection onNavigate={close} /></div>
        </div>
      </dialog>

      <aside className="sticky top-0 hidden h-dvh w-[15rem] shrink-0 flex-col overflow-y-auto border-r border-rail-border bg-rail px-4 py-5 text-rail-text md:flex lg:w-[15rem] lg:px-5">
        <Link href="/" aria-label="DevPulse home" className="mb-10 self-start rounded-lg px-1 focus-visible:outline-signal"><Logo /></Link>
        <NavLinks pathname={pathname} />
        <div className="mt-5 border-t border-rail-border pt-3"><AccountSection /></div>
      </aside>
    </>
  );
}
