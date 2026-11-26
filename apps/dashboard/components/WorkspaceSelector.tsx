"use client";

import Link from "next/link";
import { useAuth } from "@/lib/auth-context";

export default function WorkspaceSelector() {
  const { user, workspaces, selectedWorkspaceID, selectWorkspace, loading, usingEnvKey } = useAuth();

  if (!user || workspaces.length === 0) {
    return (
      <div className="context-control min-h-9 text-xs font-bold text-muted-foreground">
        {loading ? "Loading workspace…" : usingEnvKey ? "API key workspace" : user ? "No workspace" : <Link className="text-primary underline" href="/login">Sign in</Link>}
      </div>
    );
  }

  return (
    <label className="context-control">
      <span className="sr-only">Workspace</span>
      <span aria-hidden="true" className="grid size-5 shrink-0 place-items-center rounded-sm bg-secondary text-[10px] font-extrabold text-primary">
        {workspaces.find((membership) => membership.workspace_id === selectedWorkspaceID)?.workspace_name.slice(0, 1).toUpperCase() ?? "W"}
      </span>
      <select
        aria-label="Select workspace"
        value={selectedWorkspaceID ?? ""}
        onChange={(event) => selectWorkspace(event.target.value)}
      >
        {workspaces.map((membership) => (
          <option key={membership.workspace_id} value={membership.workspace_id}>{membership.workspace_name}</option>
        ))}
      </select>
    </label>
  );
}
