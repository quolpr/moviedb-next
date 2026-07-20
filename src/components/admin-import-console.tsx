"use client";

import {
  startTransition,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from "react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { SaveIcon, Trash2Icon } from "lucide-react";
import {
  IMDB_DATASETS,
  type SerializedImportLog,
  type SerializedImportJob,
} from "@/lib/imdb-import-shared";
import type { SerializedProxySettings } from "@/lib/proxy-settings";

type AdminImportConsoleProps = {
  initialJob: SerializedImportJob | null;
  initialLogs: SerializedImportLog[];
  initialProxySettings: SerializedProxySettings;
  username: string;
};

const POLL_INTERVAL_MS = 2_000;

function formatTimestamp(value: string | null) {
  if (!value) return "—";
  return new Date(value).toLocaleString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function formatLogLine(entry: SerializedImportLog) {
  const ts = new Date(entry.createdAt).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  return `[${ts}] [${entry.phase}] ${entry.message}`;
}

function getProgress(job: SerializedImportJob | null) {
  if (!job) return 0;
  if (job.status === "completed") return 100;

  if (job.phase === "importing" && job.totalFiles > 0) {
    const completedFiles = Math.max(job.fileIndex - 1, 0);
    const currentFileShare =
      job.totalRows > 0 ? job.rowsProcessed / job.totalRows : 0;
    return Math.min(
      ((completedFiles + currentFileShare) / job.totalFiles) * 100,
      99.4,
    );
  }

  if (job.phase === "indexing" || job.phase === "analyzing") return 99.5;
  if (job.status === "failed") return 100;
  return job.status === "running" ? 2 : 0;
}

function StatusBadge({
  status,
}: {
  status: SerializedImportJob["status"] | "idle";
}) {
  const variants: Record<string, string> = {
    running:
      "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30",
    completed:
      "bg-sky-500/15 text-sky-600 dark:text-sky-400 border-sky-500/30",
    failed: "bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/30",
    queued:
      "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30",
    idle: "bg-muted text-muted-foreground border-border",
  };

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${variants[status] ?? variants.idle}`}
    >
      {status}
    </span>
  );
}

export function AdminImportConsole({
  initialJob,
  initialLogs,
  initialProxySettings,
  username,
}: AdminImportConsoleProps) {
  const [job, setJob] = useState(initialJob);
  const [logs, setLogs] = useState(initialLogs);
  const [proxySettings, setProxySettings] = useState(initialProxySettings);
  const [proxyEnabled, setProxyEnabled] = useState(
    initialProxySettings.enabled,
  );
  const [proxyUrl, setProxyUrl] = useState("");
  const [proxyError, setProxyError] = useState<string | null>(null);
  const [isSavingProxy, setIsSavingProxy] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const logRef = useRef<HTMLDivElement>(null);

  const refreshJob = useEffectEvent(async () => {
    const response = await fetch("/api/admin/imdb-import", {
      cache: "no-store",
    });
    if (!response.ok) return;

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
    const timer = window.setInterval(() => void refreshJob(), POLL_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, []);

  // Auto-scroll log to bottom whenever logs update
  useEffect(() => {
    if (logRef.current) {
      logRef.current.scrollTop = logRef.current.scrollHeight;
    }
  }, [logs]);

  const handleStart = async () => {
    setIsStarting(true);
    try {
      const response = await fetch("/api/admin/imdb-import", { method: "POST" });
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

  const saveProxySettings = async (proxyUrlUpdate?: string | null) => {
    setIsSavingProxy(true);
    setProxyError(null);

    try {
      const response = await fetch("/api/admin/proxy-settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          enabled: proxyUrlUpdate === null ? false : proxyEnabled,
          ...(proxyUrlUpdate !== undefined
            ? { proxyUrl: proxyUrlUpdate }
            : {}),
        }),
      });
      const data = (await response.json()) as
        | SerializedProxySettings
        | { error: string };

      if (!response.ok || "error" in data) {
        throw new Error(
          "error" in data ? data.error : "Unable to save proxy settings.",
        );
      }

      setProxySettings(data);
      setProxyEnabled(data.enabled);
      setProxyUrl("");
    } catch (error) {
      setProxyError(
        error instanceof Error ? error.message : "Unable to save proxy settings.",
      );
    } finally {
      setIsSavingProxy(false);
    }
  };

  const handleProxySubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextProxyUrl = proxyUrl.trim();
    void saveProxySettings(nextProxyUrl || undefined);
  };

  const progress = getProgress(job);
  const canStart = !job || job.status === "completed" || job.status === "failed";
  const isRunning =
    isStarting || job?.status === "queued" || job?.status === "running";

  const jobRows: [string, string][] = [
    ["Started", formatTimestamp(job?.startedAt ?? null)],
    ["Updated", formatTimestamp(job?.updatedAt ?? null)],
    ["Finished", formatTimestamp(job?.finishedAt ?? null)],
    ["Phase", job?.phase ?? "—"],
    ["Table", job?.currentTable ?? "—"],
    ["File", job?.currentFile ?? "—"],
    [
      "Rows",
      `${(job?.rowsProcessed ?? 0).toLocaleString()} / ${(job?.totalRows ?? 0).toLocaleString()}`,
    ],
  ];

  return (
    <div className="mx-auto max-w-6xl px-6 py-10 space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="font-heading text-3xl font-semibold tracking-tight">
            IMDb Import
          </h1>
          <p className="mt-1 text-sm text-muted-foreground max-w-md">
            Refresh the local IMDb mirror. You can leave the page without
            killing the job.
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <StatusBadge status={job?.status ?? "idle"} />
          <Button onClick={handleStart} disabled={!canStart || isStarting}>
            {isRunning ? "Import Running…" : "Start Import"}
          </Button>
        </div>
      </div>

      <Card>
        <form className="flex flex-col gap-4 py-4" onSubmit={handleProxySubmit}>
          <CardHeader>
            <CardTitle>Outbound proxy</CardTitle>
            <CardDescription>
              Routes IMDb downloads, TMDB lookups, and poster requests through
              a SOCKS proxy.
            </CardDescription>
            <CardAction>
              <Switch
                aria-label="Enable outbound proxy"
                checked={proxyEnabled}
                disabled={isSavingProxy}
                onCheckedChange={setProxyEnabled}
              />
            </CardAction>
          </CardHeader>
          <CardContent>
            <FieldGroup>
              <Field data-invalid={Boolean(proxyError)}>
                <FieldLabel htmlFor="proxy-url">Proxy URL</FieldLabel>
                <Input
                  id="proxy-url"
                  type="password"
                  autoComplete="new-password"
                  aria-invalid={Boolean(proxyError)}
                  disabled={isSavingProxy}
                  value={proxyUrl}
                  onChange={(event) => setProxyUrl(event.target.value)}
                  placeholder={
                    proxySettings.configured
                      ? "Leave blank to keep the saved URL"
                      : "socks5h://user:password@host:port"
                  }
                />
                <FieldDescription>
                  {proxySettings.displayUrl
                    ? `Saved as ${proxySettings.displayUrl}`
                    : "No proxy URL is saved."}
                </FieldDescription>
                <FieldError>{proxyError}</FieldError>
              </Field>
            </FieldGroup>
          </CardContent>
          <CardFooter className="justify-between gap-3">
            <Button
              type="button"
              variant="destructive"
              disabled={!proxySettings.configured || isSavingProxy}
              onClick={() => void saveProxySettings(null)}
            >
              <Trash2Icon data-icon="inline-start" />
              Clear
            </Button>
            <Button type="submit" disabled={isSavingProxy}>
              <SaveIcon data-icon="inline-start" />
              {isSavingProxy ? "Saving..." : "Save proxy"}
            </Button>
          </CardFooter>
        </form>
      </Card>

      <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
        {/* Left column */}
        <div className="space-y-6">
          {/* Progress bar */}
          <Card>
            <div className="p-5">
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium">Overall progress</span>
                <span className="text-muted-foreground tabular-nums">
                  {progress.toFixed(1)}%
                </span>
              </div>
              <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-foreground transition-[width] duration-500"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
            {(job?.message || job?.error) && (
              <div className="border-t px-5 py-4 space-y-2">
                {job.message && (
                  <p className="text-sm text-muted-foreground">{job.message}</p>
                )}
                {job.error && (
                  <p className="rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-600 dark:text-red-400">
                    {job.error}
                  </p>
                )}
              </div>
            )}
          </Card>

          {/* Job details */}
          <Card>
            <div className="p-5">
              <p className="text-sm font-medium mb-3">Job details</p>
              <dl className="text-sm">
                {jobRows.map(([label, value], i) => (
                  <div
                    key={label}
                    className={`flex items-baseline justify-between gap-6 py-2 ${
                      i < jobRows.length - 1 ? "border-b border-border/40" : ""
                    }`}
                  >
                    <dt className="text-muted-foreground shrink-0">{label}</dt>
                    <dd className="text-right tabular-nums truncate">{value}</dd>
                  </div>
                ))}
              </dl>
              <div className="mt-4 pt-4 border-t border-border/40">
                <p className="text-xs text-muted-foreground">
                  Signed in as{" "}
                  <span className="font-medium text-foreground">{username}</span>
                </p>
              </div>
            </div>
          </Card>
        </div>

        {/* Right column — dataset list */}
        <Card>
          <div className="p-5">
            <p className="text-sm font-medium mb-3">Dataset sequence</p>
            <div className="space-y-1.5">
              {IMDB_DATASETS.map((dataset, index) => {
                const isDownloading =
                  job?.phase === "downloading" &&
                  job.currentFile === dataset.filename;
                const isImporting =
                  job?.phase === "importing" &&
                  job.currentFile === dataset.filename;
                const isActive = isDownloading || isImporting;
                const isDone =
                  job?.status === "completed" ||
                  (job?.phase === "importing" && job.fileIndex > index + 1) ||
                  (job?.phase !== "downloading" &&
                    job?.phase !== "queued" &&
                    job?.phase !== "preparing" &&
                    job?.fileIndex != null &&
                    job.fileIndex > index);

                const downloadPct =
                  isDownloading && job.totalDownloadBytes > 0
                    ? Math.min(
                        (job.downloadedBytes / job.totalDownloadBytes) * 100,
                        100,
                      )
                    : null;

                const importPct =
                  isImporting && job.totalRows > 0
                    ? Math.min((job.rowsProcessed / job.totalRows) * 100, 100)
                    : null;

                const activePct = downloadPct ?? importPct;

                return (
                  <div
                    key={dataset.filename}
                    className={`rounded-md border px-3 py-2.5 transition-colors ${
                      isActive
                        ? "border-foreground/25 bg-muted/60"
                        : isDone
                          ? "border-border/40 bg-muted/20"
                          : "border-border/40"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="min-w-0">
                        <p
                          className={`text-sm font-medium leading-tight ${isDone && !isActive ? "text-muted-foreground" : ""}`}
                        >
                          {dataset.table}
                        </p>
                        <p className="text-xs text-muted-foreground/70 truncate mt-0.5">
                          {dataset.filename}
                        </p>
                      </div>
                      <div className="ml-3 shrink-0 text-xs text-muted-foreground">
                        {isActive ? (
                          <Badge variant="secondary" className="text-xs">
                            {isDownloading ? "dl" : "live"}
                          </Badge>
                        ) : isDone ? (
                          "✓"
                        ) : (
                          index + 1
                        )}
                      </div>
                    </div>
                    {activePct !== null && (
                      <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-foreground/60 transition-[width] duration-300"
                          style={{ width: `${activePct}%` }}
                        />
                      </div>
                    )}
                    {isDownloading && job.totalDownloadBytes > 0 && (
                      <p className="mt-1 text-[10px] text-muted-foreground tabular-nums">
                        {(job.downloadedBytes / 1_048_576).toFixed(1)} /{" "}
                        {(job.totalDownloadBytes / 1_048_576).toFixed(1)} MB
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </Card>
      </div>

      {/* Server log */}
      <Card>
        <div className="p-5">
          <div className="flex items-center justify-between mb-3">
            <p className="text-sm font-medium">Server log</p>
            <Badge variant="secondary" className="text-xs tabular-nums">
              {logs.length} {logs.length === 1 ? "line" : "lines"}
            </Badge>
          </div>
          <div
            ref={logRef}
            className="h-64 overflow-auto rounded-md border bg-muted/30 p-3 font-mono text-xs leading-5 text-muted-foreground whitespace-pre-wrap break-all"
          >
            {logs.length === 0
              ? "No log entries yet. Start an import to see progress."
              : logs.map((entry) => formatLogLine(entry)).join("\n")}
          </div>
        </div>
      </Card>
    </div>
  );
}
