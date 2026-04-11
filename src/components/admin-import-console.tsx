"use client";

import { startTransition, useEffect, useEffectEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  IMDB_DATASETS,
  type SerializedImportLog,
  type SerializedImportJob,
} from "@/lib/imdb-import-shared";

type AdminImportConsoleProps = {
  initialJob: SerializedImportJob | null;
  initialLogs: SerializedImportLog[];
  username: string;
};

const POLL_INTERVAL_MS = 2_000;

function formatTimestamp(value: string | null) {
  if (!value) {
    return "Not available";
  }

  return new Date(value).toLocaleString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function getProgress(job: SerializedImportJob | null) {
  if (!job) {
    return 0;
  }

  if (job.status === "completed") {
    return 100;
  }

  if (job.phase === "importing" && job.totalFiles > 0) {
    const completedFiles = Math.max(job.fileIndex - 1, 0);
    const currentFileShare =
      job.totalRows > 0 ? job.rowsProcessed / job.totalRows : 0;
    return Math.min(
      ((completedFiles + currentFileShare) / job.totalFiles) * 100,
      99.4,
    );
  }

  if (job.phase === "indexing" || job.phase === "analyzing") {
    return 99.5;
  }

  if (job.status === "failed") {
    return 100;
  }

  return job.status === "running" ? 2 : 0;
}

function getStatusTone(status: SerializedImportJob["status"] | "idle") {
  switch (status) {
    case "running":
      return "bg-emerald-500/15 text-emerald-200 border-emerald-400/30";
    case "completed":
      return "bg-sky-500/15 text-sky-200 border-sky-400/30";
    case "failed":
      return "bg-red-500/15 text-red-200 border-red-400/30";
    case "queued":
      return "bg-amber-500/15 text-amber-200 border-amber-400/30";
    default:
      return "bg-white/8 text-white/70 border-white/10";
  }
}

export function AdminImportConsole({
  initialJob,
  initialLogs,
  username,
}: AdminImportConsoleProps) {
  const [job, setJob] = useState(initialJob);
  const [logs, setLogs] = useState(initialLogs);
  const [isStarting, setIsStarting] = useState(false);

  const refreshJob = useEffectEvent(async () => {
    const response = await fetch("/api/admin/imdb-import", {
      cache: "no-store",
    });

    if (!response.ok) {
      return;
    }

    const data = (await response.json()) as {
      job: SerializedImportJob | null;
      logs: SerializedImportLog[];
    };
    startTransition(() => {
      setJob(data.job);
      setLogs(data.logs);
      if (data.job?.status !== "queued" && data.job?.status !== "running") {
        setIsStarting(false);
      }
    });
  });

  useEffect(() => {
    void refreshJob();

    const timer = window.setInterval(() => {
      void refreshJob();
    }, POLL_INTERVAL_MS);

    return () => {
      window.clearInterval(timer);
    };
  }, []);

  const handleStart = async () => {
    setIsStarting(true);

    try {
      const response = await fetch("/api/admin/imdb-import", {
        method: "POST",
      });

      if (!response.ok) {
        setIsStarting(false);
        return;
      }

      const data = (await response.json()) as {
        job: SerializedImportJob | null;
        logs: SerializedImportLog[];
      };
      startTransition(() => {
        setJob(data.job);
        setLogs(data.logs);
      });
    } catch {
      setIsStarting(false);
    }
  };

  const progress = getProgress(job);
  const canStart = !job || job.status === "completed" || job.status === "failed";

  return (
    <div className="relative overflow-hidden px-6 py-10 md:px-10 md:py-14">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(245,158,11,0.16),transparent_34%),radial-gradient(circle_at_80%_20%,rgba(56,189,248,0.18),transparent_32%),linear-gradient(135deg,rgba(7,10,18,0.98),rgba(13,18,28,0.96)_42%,rgba(19,28,41,0.98))]" />
      <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.04)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.04)_1px,transparent_1px)] bg-[size:32px_32px] opacity-30" />

      <div className="relative mx-auto flex max-w-6xl flex-col gap-8">
        <section className="grid gap-6 lg:grid-cols-[1.4fr_0.9fr]">
          <Card className="overflow-hidden border-white/10 bg-white/6 shadow-[0_30px_120px_rgba(0,0,0,0.45)] backdrop-blur-xl">
            <div className="border-b border-white/10 px-6 py-5 md:px-8">
              <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
                <div className="space-y-3">
                  <p className="text-xs uppercase tracking-[0.45em] text-amber-200/70">
                    Admin Control Room
                  </p>
                  <div>
                    <h1 className="font-heading text-4xl font-semibold tracking-tight text-white md:text-5xl">
                      IMDb Import
                    </h1>
                    <p className="mt-3 max-w-2xl text-sm leading-6 text-white/68 md:text-base">
                      Refresh the local IMDb mirror, track file-by-file progress,
                      and leave the page without killing the import job.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <Badge
                    className={`rounded-full border px-3 py-1 text-xs uppercase tracking-[0.2em] ${getStatusTone(job?.status ?? "idle")}`}
                  >
                    {job?.status ?? "idle"}
                  </Badge>
                  <Button
                    onClick={handleStart}
                    disabled={!canStart || isStarting}
                    className="h-11 rounded-full border border-amber-300/30 bg-amber-300 px-6 text-sm font-semibold uppercase tracking-[0.18em] text-slate-950 shadow-[0_12px_30px_rgba(251,191,36,0.25)] hover:bg-amber-200 disabled:cursor-not-allowed disabled:bg-white/15 disabled:text-white/40"
                  >
                    {isStarting || job?.status === "queued" || job?.status === "running"
                      ? "Import Running"
                      : "Start Import"}
                  </Button>
                </div>
              </div>
            </div>

            <div className="grid gap-8 px-6 py-6 md:px-8 lg:grid-cols-[1.1fr_0.9fr]">
              <div className="space-y-5">
                <div>
                  <div className="mb-3 flex items-center justify-between text-sm text-white/65">
                    <span>Overall completion</span>
                    <span>{progress.toFixed(1)}%</span>
                  </div>
                  <div className="h-4 overflow-hidden rounded-full border border-white/10 bg-black/35">
                    <div
                      className="h-full rounded-full bg-[linear-gradient(90deg,rgba(251,191,36,0.95),rgba(56,189,248,0.95))] transition-[width] duration-500"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="rounded-3xl border border-white/10 bg-black/25 p-4">
                    <p className="text-xs uppercase tracking-[0.28em] text-white/45">
                      Signed In As
                    </p>
                    <p className="mt-3 text-lg font-semibold text-white">{username}</p>
                  </div>
                  <div className="rounded-3xl border border-white/10 bg-black/25 p-4">
                    <p className="text-xs uppercase tracking-[0.28em] text-white/45">
                      Phase
                    </p>
                    <p className="mt-3 text-lg font-semibold capitalize text-white">
                      {job?.phase ?? "idle"}
                    </p>
                  </div>
                  <div className="rounded-3xl border border-white/10 bg-black/25 p-4">
                    <p className="text-xs uppercase tracking-[0.28em] text-white/45">
                      Current File
                    </p>
                    <p className="mt-3 text-sm font-medium text-white/90">
                      {job?.currentFile ?? "Waiting"}
                    </p>
                  </div>
                </div>

                <div className="rounded-[2rem] border border-white/10 bg-black/30 p-5">
                  <p className="text-xs uppercase tracking-[0.32em] text-white/45">
                    Live Log
                  </p>
                  <p className="mt-4 text-lg leading-7 text-white/92">
                    {job?.message ?? "No import has been started yet."}
                  </p>
                  {job?.error ? (
                    <p className="mt-4 rounded-2xl border border-red-400/20 bg-red-500/10 px-4 py-3 text-sm leading-6 text-red-100">
                      {job.error}
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="rounded-[2rem] border border-white/10 bg-black/32 p-5">
                <p className="text-xs uppercase tracking-[0.32em] text-white/45">
                  Job Details
                </p>
                <dl className="mt-5 grid gap-4 text-sm">
                  <div className="flex items-start justify-between gap-4 border-b border-white/8 pb-4">
                    <dt className="text-white/50">Started</dt>
                    <dd className="text-right text-white/90">
                      {formatTimestamp(job?.startedAt ?? null)}
                    </dd>
                  </div>
                  <div className="flex items-start justify-between gap-4 border-b border-white/8 pb-4">
                    <dt className="text-white/50">Updated</dt>
                    <dd className="text-right text-white/90">
                      {formatTimestamp(job?.updatedAt ?? null)}
                    </dd>
                  </div>
                  <div className="flex items-start justify-between gap-4 border-b border-white/8 pb-4">
                    <dt className="text-white/50">Finished</dt>
                    <dd className="text-right text-white/90">
                      {formatTimestamp(job?.finishedAt ?? null)}
                    </dd>
                  </div>
                  <div className="flex items-start justify-between gap-4 border-b border-white/8 pb-4">
                    <dt className="text-white/50">Table</dt>
                    <dd className="text-right text-white/90">
                      {job?.currentTable ?? "Not active"}
                    </dd>
                  </div>
                  <div className="flex items-start justify-between gap-4">
                    <dt className="text-white/50">Rows</dt>
                    <dd className="text-right text-white/90">
                      {(job?.rowsProcessed ?? 0).toLocaleString()} /{" "}
                      {(job?.totalRows ?? 0).toLocaleString()}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>
          </Card>

          <Card className="border-white/10 bg-white/6 p-6 shadow-[0_30px_120px_rgba(0,0,0,0.45)] backdrop-blur-xl">
            <p className="text-xs uppercase tracking-[0.4em] text-sky-200/70">
              Dataset Sequence
            </p>
            <div className="mt-6 space-y-3">
              {IMDB_DATASETS.map((dataset, index) => {
                const isActive = job?.currentFile === dataset.filename;
                const isDone =
                  job?.status === "completed" ||
                  (job?.phase === "importing" && job.fileIndex > index + 1);

                return (
                  <div
                    key={dataset.filename}
                    className={`rounded-3xl border px-4 py-4 transition-colors ${
                      isActive
                        ? "border-amber-300/35 bg-amber-300/10"
                        : isDone
                          ? "border-emerald-300/20 bg-emerald-300/8"
                          : "border-white/10 bg-black/20"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-semibold text-white">
                          {dataset.table}
                        </p>
                        <p className="mt-1 text-xs tracking-[0.18em] text-white/45">
                          {dataset.filename}
                        </p>
                      </div>
                      <span className="text-xs uppercase tracking-[0.22em] text-white/55">
                        {isActive ? "live" : isDone ? "done" : `${index + 1}`}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
        </section>

        <Card className="border-white/10 bg-white/6 p-6 shadow-[0_30px_120px_rgba(0,0,0,0.45)] backdrop-blur-xl">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-xs uppercase tracking-[0.4em] text-emerald-200/70">
                Server Log
              </p>
              <p className="mt-3 text-sm text-white/62">
                Recent importer events mirrored from the server console.
              </p>
            </div>
            <Badge className="rounded-full border border-white/10 bg-white/6 px-3 py-1 text-[11px] uppercase tracking-[0.2em] text-white/65">
              {logs.length} lines
            </Badge>
          </div>

          <div className="mt-6 max-h-[28rem] overflow-auto rounded-[1.75rem] border border-white/10 bg-black/35 p-4">
            {logs.length === 0 ? (
              <p className="text-sm text-white/45">
                No log lines yet. Start an import to stream detailed progress.
              </p>
            ) : (
              <div className="space-y-3 font-mono text-xs leading-6">
                {logs.map((entry) => (
                  <div
                    key={entry.id}
                    className="rounded-2xl border border-white/8 bg-white/[0.03] px-4 py-3 text-white/80"
                  >
                    <div className="flex flex-wrap items-center gap-3 text-[10px] uppercase tracking-[0.24em] text-white/42">
                      <span>{formatTimestamp(entry.createdAt)}</span>
                      <span>{entry.phase}</span>
                    </div>
                    <p className="mt-2 text-white/88">{entry.message}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
