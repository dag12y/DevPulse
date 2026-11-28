"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { useAuth } from "@/lib/auth-context";
import { isPublicPath, safeNext } from "@/lib/paths";
import Sidebar from "@/components/Sidebar";
import ProjectSelector from "@/components/ProjectSelector";
import ThemeToggle from "@/components/ThemeToggle";
import WorkspaceSelector from "@/components/WorkspaceSelector";

export default function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading, usingEnvKey } = useAuth();

  // The client-side guard covers SPA navigations and sessions that expired
  // after a page was opened.
  useEffect(() => {
    if (loading || usingEnvKey || user || isPublicPath(pathname)) return;
    const target = pathname + window.location.search;
    router.replace(`/login?next=${encodeURIComponent(safeNext(target))}`);
  }, [loading, usingEnvKey, user, pathname, router]);

  if (isPublicPath(pathname)) {
    return <main id="main-content" className="min-w-0 flex-1">{children}</main>;
  }
  return (
    <div className="min-h-dvh md:flex md:bg-rail">
      <Sidebar />
      <div className="min-w-0 flex-1 bg-background">
        <header className="sticky top-0 z-20 border-b border-border bg-card/95 backdrop-blur-md">
          <div className="mx-auto flex min-h-18 max-w-[100rem] flex-wrap items-center justify-between gap-2 px-4 py-2 lg:px-9">
            <div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 md:flex md:flex-wrap">
              <WorkspaceSelector />
              <span aria-hidden="true" className="text-sm font-medium text-muted-foreground">/</span>
              <ProjectSelector />
            </div>
            <div className="hidden md:block"><ThemeToggle /></div>
          </div>
        </header>
        <main id="main-content" className="min-w-0">{children}</main>
      </div>
    </div>
  );
}
