"use client";

import { useEffect, useState } from "react";
import ReportHeader from "@/components/ReportHeader";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import { useAuth } from "@/lib/auth-context";
import { useProject } from "@/lib/project-context";
import { deleteFunnel, listFunnels, saveFunnel, type Funnel, type FunnelDefinition } from "@/lib/funnels-api";
import type { ReportRange } from "@/lib/api";
import FunnelEditor from "./FunnelEditor";
import FunnelResults from "./FunnelResults";

function readFunnelSelection() {
  if (typeof window === "undefined") return "";
  return new URLSearchParams(window.location.search).get("funnel") ?? "";
}

export default function FunnelsPage() {
  const { selectedTrackingId, range } = useProject();
  const { selectedMembership, usingEnvKey } = useAuth();
  const role = selectedMembership?.role;
  const canManage = role === "owner" || role === "admin" || usingEnvKey;

  return (
    <div className="page-content space-y-7">
      {selectedTrackingId ? (
        <ProjectFunnels key={selectedTrackingId} projectId={selectedTrackingId} range={range} canManage={canManage} />
      ) : <ReportHeader title="Funnels" />}
    </div>
  );
}

function ProjectFunnels({
  projectId, range, canManage,
}: {
  projectId: string;
  range: ReportRange;
  canManage: boolean;
}) {
  const [funnels, setFunnels] = useState<Funnel[]>();
  const [listError, setListError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [selectedId, setSelectedId] = useState(readFunnelSelection);
  const [editor, setEditor] = useState<{ funnel: Funnel | null }>();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, setPending] = useState(false);
  const [mutationError, setMutationError] = useState("");

  useEffect(() => {
    function restoreSelection() {
      setSelectedId(readFunnelSelection());
    }
    window.addEventListener("popstate", restoreSelection);
    return () => window.removeEventListener("popstate", restoreSelection);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    listFunnels(projectId, controller.signal)
      .then((list) => {
        if (!controller.signal.aborted) setFunnels(list);
      })
      .catch((error: Error) => {
        if (!controller.signal.aborted) setListError(error.message);
      });
    return () => controller.abort();
  }, [projectId, attempt]);

  const selected = funnels?.find((funnel) => funnel.id === selectedId) ?? funnels?.[0];

  function selectFunnel(id: string) {
    setSelectedId(id);
    const url = new URL(window.location.href);
    if (url.pathname !== "/funnels" || url.searchParams.get("project") !== projectId) return;
    if (id) url.searchParams.set("funnel", id);
    else url.searchParams.delete("funnel");
    window.history.replaceState(null, "", url);
  }

  async function save(definition: FunnelDefinition) {
    setPending(true);
    setMutationError("");
    try {
      const saved = await saveFunnel(projectId, definition, editor?.funnel?.id);
      setFunnels((previous) => (
        previous?.some((funnel) => funnel.id === saved.id)
          ? previous.map((funnel) => funnel.id === saved.id ? saved : funnel)
          : [...(previous ?? []), saved]
      ));
      selectFunnel(saved.id);
      setEditor(undefined);
    } catch (error) {
      setMutationError(error instanceof Error ? error.message : "Couldn’t save the funnel.");
    } finally {
      setPending(false);
    }
  }

  async function remove(funnel: Funnel) {
    setPending(true);
    setMutationError("");
    try {
      await deleteFunnel(projectId, funnel.id);
      setFunnels((previous) => previous?.filter((item) => item.id !== funnel.id));
      selectFunnel("");
      setConfirmDelete(false);
    } catch (error) {
      setMutationError(error instanceof Error ? error.message : "Couldn’t delete the funnel.");
    } finally {
      setPending(false);
    }
  }

  if (listError) {
    return (
      <>
        <ReportHeader title="Funnels" />
        <Card>
          <p role="alert" className="mb-2 text-sm text-destructive">{listError}</p>
          <Button
            type="button" variant="outline" size="sm" fullWidth={false}
            onClick={() => {
              setListError("");
              setAttempt((count) => count + 1);
            }}
          >
            Retry
          </Button>
        </Card>
      </>
    );
  }
  if (!funnels) return (
    <>
      <ReportHeader title="Funnels" />
      <Card role="status" className="text-sm text-muted-foreground">Loading funnels…</Card>
    </>
  );

  const locked = Boolean(editor || confirmDelete || pending);
  return (
    <div className="space-y-4">
      <ReportHeader title="Funnels" linkParams={selected ? { funnel: selected.id } : undefined} />
      <Card className="flex flex-wrap items-end gap-2">
        {funnels.length ? (
          <label className="grid min-w-0 max-w-full gap-1 text-sm font-medium">
            Saved funnel
            <select
              value={selected?.id ?? ""}
              onChange={(event) => selectFunnel(event.target.value)}
              disabled={locked}
              className="max-w-full rounded-lg border border-border bg-card px-3 py-2 text-sm"
            >
              {funnels.map((funnel) => <option key={funnel.id} value={funnel.id}>{funnel.name}</option>)}
            </select>
          </label>
        ) : (
          <p className="mr-auto self-center text-sm text-muted-foreground">
            {canManage ? "Create a funnel to see where sessions drop off." : "This project has no saved funnels yet."}
          </p>
        )}
        {canManage && (
          <>
            <Button type="button" size="sm" fullWidth={false} disabled={locked} onClick={() => setEditor({ funnel: null })}>
              New funnel
            </Button>
            {selected && (
              <>
                <Button type="button" variant="outline" size="sm" fullWidth={false} disabled={locked} onClick={() => setEditor({ funnel: selected })}>
                  Edit
                </Button>
                <Button type="button" variant="ghost" size="sm" fullWidth={false} disabled={locked} onClick={() => setConfirmDelete(true)}>
                  Delete
                </Button>
              </>
            )}
          </>
        )}
      </Card>

      {mutationError && <p role="alert" className="text-sm text-destructive">{mutationError}</p>}
      {editor && (
        <FunnelEditor initial={editor.funnel} saving={pending} onSubmit={save} onCancel={() => {
          setMutationError("");
          setEditor(undefined);
        }} />
      )}
      {confirmDelete && selected && (
        <Card as="section" aria-label="Confirm funnel deletion" className="space-y-3">
          <p className="text-sm">Delete the funnel “{selected.name}”?</p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="danger" size="sm" fullWidth={false} loading={pending} onClick={() => remove(selected)}>
              Delete funnel
            </Button>
            <Button type="button" variant="ghost" size="sm" fullWidth={false} disabled={pending} onClick={() => {
              setMutationError("");
              setConfirmDelete(false);
            }}>
              Cancel
            </Button>
          </div>
        </Card>
      )}
      {selected && <FunnelResults projectId={projectId} funnel={selected} range={range} />}
    </div>
  );
}
