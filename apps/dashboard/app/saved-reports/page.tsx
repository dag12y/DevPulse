"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState, type FormEvent } from "react";
import ReportHeader from "@/components/ReportHeader";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import TextField from "@/components/ui/TextField";
import { useAuth } from "@/lib/auth-context";
import { useProject } from "@/lib/project-context";
import { deleteReport, listReports, saveReport, type SavedReport } from "./api";
import { filterSavedReports, ReportDetails, ReportLibraryFilters, type ReportType } from "./report-details";

export default function SavedReportsPage() {
  return (
    <div className="page-content space-y-7">
      <ReportHeader title="Saved reports" showDateRange={false} showSaveReport={false} />
      <Suspense fallback={<p role="status" className="text-sm text-muted-foreground">Loading saved reports…</p>}>
        <SelectedProjectReports />
      </Suspense>
    </div>
  );
}

function SelectedProjectReports() {
  const search = useSearchParams();
  const { selectedMembership, selectedWorkspaceID, usingEnvKey } = useAuth();
  const { loading, selectedTrackingId } = useProject();
  if (loading) return <p role="status" className="text-sm text-muted-foreground">Loading saved reports…</p>;
  if (!selectedTrackingId) return null;

  const canManage = usingEnvKey || selectedMembership?.role === "owner" || selectedMembership?.role === "admin";
  const candidate = search.get("view") ?? "";
  const candidateProject = new URLSearchParams(candidate.split("?")[1]).get("project");
  const draftHref = candidateProject === selectedTrackingId ? candidate : "";
  return (
    <ProjectReports
      key={`${selectedWorkspaceID}:${selectedTrackingId}:${draftHref}`}
      projectId={selectedTrackingId}
      canManage={canManage}
      draftHref={draftHref}
    />
  );
}

function ProjectReports({ projectId, canManage, draftHref }: { projectId: string; canManage: boolean; draftHref: string }) {
  const [reports, setReports] = useState<SavedReport[]>();
  const [search, setSearch] = useState("");
  const [reportType, setReportType] = useState<ReportType>("all");
  const [listError, setListError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [name, setName] = useState("");
  const [href, setHref] = useState(draftHref);
  const [renaming, setRenaming] = useState<SavedReport | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [deleting, setDeleting] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [mutationError, setMutationError] = useState("");
  const [feedback, setFeedback] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    listReports(projectId, controller.signal).then(
      (items) => {
        if (!controller.signal.aborted) setReports(items);
      },
      (error: Error) => {
        if (!controller.signal.aborted) setListError(error.message);
      },
    );
    return () => controller.abort();
  }, [attempt, projectId]);

  async function mutate(action: () => Promise<void>, success: string) {
    setPending(true);
    setMutationError("");
    setFeedback("");
    try {
      await action();
      setFeedback(success);
    } catch (error) {
      setMutationError(error instanceof Error ? error.message : "Unable to update saved reports");
    } finally {
      setPending(false);
    }
  }

  async function create(event: FormEvent<HTMLElement>) {
    event.preventDefault();
    await mutate(async () => {
      const created = await saveReport(projectId, { name, href });
      setReports((items) => [...(items ?? []), created]);
      setName("");
      setHref("");
    }, "Report saved");
  }

  async function rename(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const target = renaming;
    if (!target) return;
    await mutate(async () => {
      const updated = await saveReport(projectId, { name: renameValue, href: target.href }, target.id);
      setReports((items) => items?.map((item) => item.id === updated.id ? updated : item));
      setRenaming(null);
    }, "Report renamed");
  }

  async function remove(report: SavedReport) {
    await mutate(async () => {
      await deleteReport(projectId, report.id);
      setReports((items) => items?.filter((item) => item.id !== report.id));
      setDeleting(null);
    }, "Report deleted");
  }

  if (listError) {
    return (
      <Card className="space-y-3">
        <p role="alert" className="text-sm text-destructive">{listError}</p>
        <Button type="button" fullWidth={false} variant="outline" onClick={() => {
          setListError("");
          setAttempt((value) => value + 1);
        }}>
          Retry
        </Button>
      </Card>
    );
  }
  if (!reports) return <p role="status" className="text-sm text-muted-foreground">Loading saved reports…</p>;
  const visibleReports = filterSavedReports(reports, search, reportType);

  return (
    <div className="space-y-5">
      {canManage && (
        <Card as="form" onSubmit={create} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField label="Report name" value={name} onChange={(event) => setName(event.target.value)} required maxLength={100} disabled={pending} />
            <TextField label="Report link" value={href} onChange={(event) => setHref(event.target.value)} required maxLength={2048} placeholder="/traffic?days=7" disabled={pending} />
          </div>
          <Button fullWidth={false} disabled={pending}>Save report</Button>
        </Card>
      )}
      {mutationError && <p role="alert" className="text-sm text-destructive">{mutationError}</p>}
      {feedback && <p role="status" className="text-sm text-muted-foreground">{feedback}</p>}
      {reports.length > 0 && (
        <ReportLibraryFilters
          search={search}
          onSearchChange={setSearch}
          reportType={reportType}
          onReportTypeChange={setReportType}
        />
      )}

      {reports.length === 0 ? (
        <Card className="text-sm text-muted-foreground">
          {canManage ? "No saved reports yet. Use Save report from an analytics report to add one." : "This project has no saved reports yet."}
        </Card>
      ) : visibleReports.length === 0 ? (
        <Card className="text-sm text-muted-foreground">No saved reports match your filters.</Card>
      ) : (
        <ul className="space-y-3" aria-label="Saved reports">
          {visibleReports.map((report) => (
            <Card as="li" key={report.id} className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  {/* Use document navigation so the project provider restores the report's range and filters. */}
                  <a href={report.href} className="break-words font-semibold text-primary hover:underline">{report.name}</a>
                  <ReportDetails href={report.href} />
                </div>
                {canManage && (
                  <div className="flex items-center gap-2">
                    <Button type="button" variant="outline" size="sm" fullWidth={false} disabled={pending} onClick={() => {
                      setRenameValue(report.name);
                      setRenaming(report);
                      setDeleting(null);
                    }}>Rename</Button>
                    <Button type="button" variant="ghost" size="sm" fullWidth={false} disabled={pending} onClick={() => {
                      setDeleting(report.id);
                      setRenaming(null);
                    }}>Delete</Button>
                  </div>
                )}
              </div>
              {canManage && renaming?.id === report.id && (
                <form className="space-y-3" onSubmit={rename}>
                  <TextField label="New report name" required maxLength={100} value={renameValue} disabled={pending} onChange={(event) => setRenameValue(event.target.value)} />
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" fullWidth={false} disabled={pending}>Save changes</Button>
                    <Button type="button" variant="ghost" size="sm" fullWidth={false} disabled={pending} onClick={() => setRenaming(null)}>Cancel</Button>
                  </div>
                </form>
              )}
              {canManage && deleting === report.id && (
                <div className="space-y-3">
                  <p className="break-words text-sm">Delete {report.name} from this project’s saved reports?</p>
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" variant="danger" size="sm" fullWidth={false} disabled={pending} onClick={() => remove(report)}>Delete report</Button>
                    <Button type="button" variant="ghost" size="sm" fullWidth={false} disabled={pending} onClick={() => setDeleting(null)}>Cancel</Button>
                  </div>
                </div>
              )}
            </Card>
          ))}
        </ul>
      )}
    </div>
  );
}
