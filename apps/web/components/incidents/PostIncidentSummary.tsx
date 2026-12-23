// Answers: what happened, who did what, when, what was decided, how was it resolved.
// The server builds all of it. This component only displays it.

"use client";

import { useEffect, useState } from "react";
import { incidentsApi, IncidentSummary } from "@/lib/api";
import { formatDuration } from "@/lib/format";
import { incidentStatusColorClass, PANEL } from "@/components/ui/kit";

const PHASE_LABELS: Record<string, string> = {
  DETECTED: "Detected",
  ACKNOWLEDGED: "Acknowledged",
  INVESTIGATING: "Investigating",
  IDENTIFIED: "Identified",
  MITIGATING: "Mitigating",
};

function formatDateTime(dateString: string) {
  return new Date(dateString).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export function PostIncidentSummary({ incidentId, status }: { incidentId: string; status: string }) {
  const [summary, setSummary] = useState<IncidentSummary | null>(null);
  // Which load failed (keyed by incident + status), so a retry after a status change starts clean
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const key = `${incidentId}:${status}`;

  // Load on mount, and load again whenever the status changes (e.g. just resolved)
  useEffect(() => {
    let cancelled = false;
    incidentsApi
      .getSummary(incidentId)
      .then((r) => {
        if (cancelled) return;
        setSummary(r.summary);
        setFailedKey(null);
      })
      .catch(() => {
        if (!cancelled) setFailedKey(key);
      });
    return () => {
      cancelled = true;
    };
  }, [incidentId, status, key]);

  if (failedKey === key) {
    return <p role="alert" className="py-6 text-center text-sm text-destructive">Could not load the summary.</p>;
  }
  if (!summary) {
    return <p className="py-6 text-center text-sm text-muted-foreground">Loading summary...</p>;
  }

  const totalPhaseMs = summary.phases.reduce((sum, p) => sum + p.durationMs, 0);

  return (
    <div className="space-y-4">
      {summary.inProgress && (
        <div role="status" className="alert alert-info">
          This incident is still in progress. The figures below are the story so far.
        </div>
      )}

      {/* Key numbers: one ruled strip, not four cards */}
      <dl className={`${PANEL} grid grid-cols-2 divide-border lg:grid-cols-4 lg:divide-x`}>
        <Stat label={summary.inProgress ? "Open for" : "Duration"} value={formatDuration(summary.durationMs)} />
        <Stat label="Time to acknowledge" value={formatDuration(summary.timeToAcknowledgeMs)} />
        <Stat label="Tasks done" value={`${summary.counts.tasksCompleted} / ${summary.counts.tasks}`} />
        <Stat label="Decisions" value={String(summary.counts.decisions)} />
      </dl>

      {/* How it was resolved */}
      <Card title="Resolution">
        {summary.resolution ? (
          <p className="whitespace-pre-wrap text-sm text-foreground">{summary.resolution}</p>
        ) : (
          <p className="text-sm text-muted-foreground">
            {summary.inProgress ? "Not resolved yet." : "No resolution note was recorded."}
          </p>
        )}
        <p className="mt-3 text-xs text-muted-foreground">
          Started {formatDateTime(summary.startedAt)}
          {summary.resolvedAt && ` · Resolved ${formatDateTime(summary.resolvedAt)}`}
          {summary.commander && ` · Commander: ${summary.commander}`}
        </p>
      </Card>

      {/* Where the time went */}
      <Card title="Time in each phase">
        {summary.phases.length === 0 ? (
          <p className="text-sm text-muted-foreground">No data yet.</p>
        ) : (
          <ul className="space-y-2.5">
            {summary.phases.map((p) => {
              const percent = totalPhaseMs > 0 ? (p.durationMs / totalPhaseMs) * 100 : 0;
              return (
                <li key={p.status} className="grid grid-cols-[6.5rem_minmax(0,1fr)_4rem] items-center gap-3">
                  <span className={`truncate text-sm status-text ${incidentStatusColorClass(p.status)}`}>
                    {PHASE_LABELS[p.status] ?? p.status}
                  </span>
                  <span className="h-2 overflow-hidden rounded-[2px] bg-elevated">
                    <span
                      className={`block h-full rounded-[2px] status-fill ${incidentStatusColorClass(p.status)}`}
                      style={{ width: `${percent}%` }}
                    />
                  </span>
                  <span className="tnum text-right font-mono text-xs text-foreground">
                    {formatDuration(p.durationMs)}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {/* Who did what */}
      <Card title="Who did what">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-muted-foreground">
                <th className="pb-2 font-medium">Responder</th>
                <th className="pb-2 text-right font-medium">Tasks done</th>
                <th className="pb-2 text-right font-medium">Comments</th>
                <th className="pb-2 text-right font-medium">Decisions</th>
              </tr>
            </thead>
            <tbody>
              {summary.people.map((p) => (
                <tr key={p.userId} className="border-t border-border">
                  <td className="py-2 text-foreground">
                    {p.name}
                    {p.isCommander && (
                      <span className="ml-2 rounded-sm border border-border px-1.5 py-0.5 text-[11px] text-muted-foreground">
                        Commander
                      </span>
                    )}
                  </td>
                  <td className="tnum py-2 text-right text-muted-foreground">{p.tasksCompleted}</td>
                  <td className="tnum py-2 text-right text-muted-foreground">{p.comments}</td>
                  <td className="tnum py-2 text-right text-muted-foreground">{p.decisions}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Decisions */}
      <Card title="Decisions made">
        {summary.decisions.length === 0 ? (
          <p className="text-sm text-muted-foreground">No decisions were logged.</p>
        ) : (
          <ul className="space-y-4">
            {summary.decisions.map((d, i) => (
              <li key={i} className="text-sm">
                <p className="font-medium text-foreground">{d.decisionText}</p>
                <p className="mt-0.5 text-muted-foreground">{d.reason}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {d.madeBy ?? "Unknown user"} · {formatDateTime(d.createdAt)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="px-5 py-4">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="tnum mt-1 text-2xl font-semibold text-foreground">{value}</dd>
    </div>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className={`${PANEL} p-5`}>
      <h3 className="mb-3 text-sm font-semibold text-foreground">{title}</h3>
      {children}
    </section>
  );
}
