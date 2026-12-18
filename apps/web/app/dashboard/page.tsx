// app/dashboard/page.tsx
// Operational overview: what is on fire, what is assigned to me, what just happened.
// Route: /dashboard

"use client";

import { useEffect, useState, type KeyboardEvent } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { incidentsApi, Incident, TimelineEvent } from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";
import { formatDuration } from "@/lib/format";
import { StatusPill } from "@/components/incidents/StatusBadge";
import { EVENT_LABELS } from "@/components/incidents/Timeline";
import {
  Avatar,
  EmptyState,
  PANEL,
  PanelHeader,
  SEVERITY,
  SEVERITY_ORDER,
  SeverityChip,
  Skeleton,
  elapsedSince,
  severityOf,
  shortId,
  timeAgo,
} from "@/components/ui/kit";

const PAGE_SIZE = 6;

type Tab = "active" | "resolved";

const isFinished = (i: Incident) => i.status === "RESOLVED" || i.status === "CLOSED";
const byNewest = (a: Incident, b: Incident) =>
  new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
// Worst severity first, then newest
const bySeverity = (a: Incident, b: Incident) =>
  a.severity.localeCompare(b.severity) || byNewest(a, b);

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}

export default function DashboardPage() {
  const { user } = useAuth();
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("active");
  const [pages, setPages] = useState<Record<Tab, number>>({ active: 1, resolved: 1 });
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    async function load() {
      try {
        const result = await incidentsApi.list();
        setIncidents(result.incidents);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load incidents");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);

  if (loading) {
    return (
      <div role="status" className="mx-auto max-w-[1400px] space-y-8">
        <span className="sr-only">Loading dashboard</span>
        <div className="space-y-2">
          <Skeleton className="h-7 w-56" />
          <Skeleton className="h-4 w-72 max-w-full" />
        </div>
        <div className={`${PANEL} grid grid-cols-2 gap-px overflow-hidden bg-border lg:grid-cols-4`}>
          {[0, 1, 2, 3].map((n) => (
            <div key={n} className="space-y-3 bg-surface px-5 py-4">
              <Skeleton className="h-3 w-16" />
              <Skeleton className="h-8 w-12" />
              <Skeleton className="h-3 w-24" />
            </div>
          ))}
        </div>
        <div className={`${PANEL} divide-y divide-border`}>
          {[0, 1, 2].map((n) => (
            <div key={n} className="space-y-2.5 px-4 py-3.5">
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-3 w-1/2" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-md py-12">
        <div role="alert" className="alert alert-danger">
          {error}
        </div>
      </div>
    );
  }

  // ---- Values derived from the loaded incidents (display only) ----
  const active = incidents.filter((i) => !isFinished(i)).sort(bySeverity);
  const resolved = incidents.filter(isFinished).sort(byNewest);
  const critical = active.filter((i) => i.severity === "SEV1");
  const firstName = user?.name?.split(" ")[0];

  const resolutionTimes = resolved
    .filter((i) => i.resolvedAt)
    .map((i) => new Date(i.resolvedAt as string).getTime() - new Date(i.createdAt).getTime());
  const avgResolution = resolutionTimes.length
    ? resolutionTimes.reduce((a, b) => a + b, 0) / resolutionTimes.length
    : null;

  // Tasks this person has claimed and not finished, across active incidents
  const myTasks = active.flatMap((incident) =>
    incident.tasks
      .filter((t) => t.status === "CLAIMED" && t.claimedBy === user?.id)
      .map((task) => ({ task, incident }))
  );

  // Latest timeline events across incidents (only if the list endpoint includes them)
  const activity: { event: TimelineEvent; incident: Incident }[] = incidents
    .flatMap((incident) => (incident.timelineEvents ?? []).map((event) => ({ event, incident })))
    .sort((a, b) => new Date(b.event.createdAt).getTime() - new Date(a.event.createdAt).getTime())
    .slice(0, 8);

  const list = tab === "active" ? active : resolved;
  const totalPages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
  const page = Math.min(pages[tab], totalPages);
  const start = (page - 1) * PAGE_SIZE;
  const visible = list.slice(start, start + PAGE_SIZE);
  const setPage = (p: number) => setPages((prev) => ({ ...prev, [tab]: p }));

  // Arrow keys switch tabs and move focus with them
  function onTabKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const nextTab: Tab = tab === "active" ? "resolved" : "active";
    setTab(nextTab);
    e.currentTarget.querySelector<HTMLElement>(`#tab-${nextTab}`)?.focus();
  }

  const sevCounts = SEVERITY_ORDER.map((s) => ({ sev: s, count: incidents.filter((i) => i.severity === s).length }));
  const maxSev = Math.max(1, ...sevCounts.map((s) => s.count));

  const days = Array.from({ length: 7 }, (_, k) => {
    const d = new Date(now);
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - (6 - k));
    return d;
  });
  const weekCounts = days.map(
    (d) => incidents.filter((i) => new Date(i.createdAt).toDateString() === d.toDateString()).length
  );
  const maxWeek = Math.max(1, ...weekCounts);

  return (
    <div className="mx-auto max-w-[1400px] space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="title-page text-foreground">
            {greeting()}
            {firstName ? `, ${firstName}` : ""}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {active.length === 0
              ? "No active incidents."
              : critical.length > 0
                ? `${critical.length} critical, ${active.length} active in total.`
                : `${active.length} active ${active.length === 1 ? "incident" : "incidents"}, none critical.`}
          </p>
        </div>
        <Link href="/incidents/new" className="btn btn-primary">
          <Plus className="h-4 w-4" aria-hidden />
          Declare incident
        </Link>
      </div>

      {/* Key figures: one ruled band (1px gaps show the rule, 2x2 on mobile, 1x4 from lg) */}
      <dl className={`${PANEL} grid grid-cols-2 gap-px overflow-hidden bg-border lg:grid-cols-4`}>
        <Figure label="Active" value={String(active.length)} note={`of ${incidents.length} total`} />
        <Figure
          label="Critical (SEV-1)"
          value={String(critical.length)}
          note={critical[0]?.title ?? "None active"}
          tone={critical.length > 0 ? "text-sev1" : undefined}
        />
        <Figure label="Resolved" value={String(resolved.length)} note="Resolved or closed" />
        <Figure
          label="Average resolution"
          value={avgResolution === null ? "—" : formatDuration(avgResolution)}
          note={avgResolution === null ? "No resolved incidents yet" : `Across ${resolutionTimes.length}`}
        />
      </dl>

      <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_22rem]">
        {/* Incidents */}
        <section aria-labelledby="incidents-title" className="min-w-0">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
            <h2 id="incidents-title" className="title-section text-foreground">
              Incidents
            </h2>
            <div
              role="tablist"
              aria-label="Incident state"
              onKeyDown={onTabKeyDown}
              className="flex gap-1 rounded-md border border-border bg-field p-0.5"
            >
              {(["active", "resolved"] as Tab[]).map((t) => (
                <button
                  key={t}
                  id={`tab-${t}`}
                  role="tab"
                  aria-selected={tab === t}
                  aria-controls="incident-list"
                  tabIndex={tab === t ? 0 : -1}
                  onClick={() => setTab(t)}
                  className={`rounded-[3px] px-3 py-1 text-sm font-medium capitalize transition-colors pointer-coarse:py-2.5 ${
                    tab === t ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {t}
                  <span className="tnum ml-1.5 text-xs opacity-80">{(t === "active" ? active : resolved).length}</span>
                </button>
              ))}
            </div>
          </div>

          <div
            id="incident-list"
            role="tabpanel"
            aria-labelledby={`tab-${tab}`}
            className={`${PANEL} overflow-hidden`}
          >
            {visible.length > 0 ? (
              <ul className="divide-y divide-border">
                {visible.map((incident) => (
                  <IncidentRow key={incident.id} incident={incident} now={now} />
                ))}
              </ul>
            ) : (
              <EmptyState
                title={tab === "active" ? "No active incidents" : "No resolved incidents"}
                hint={tab === "active" ? "Things are running smoothly." : "Resolved incidents will show up here."}
              />
            )}
          </div>

          {list.length > PAGE_SIZE && (
            <div className="mt-3 flex items-center justify-between gap-3 text-sm text-muted-foreground">
              <p className="tnum">
                {start + 1}–{Math.min(start + PAGE_SIZE, list.length)} of {list.length}
              </p>
              <nav aria-label="Incident pages" className="flex items-center gap-1">
                <button className="btn btn-secondary btn-sm btn-icon" disabled={page === 1} onClick={() => setPage(page - 1)} aria-label="Previous page">
                  <ChevronLeft className="h-4 w-4" aria-hidden />
                </button>
                <span className="tnum px-2">
                  {page} / {totalPages}
                </span>
                <button className="btn btn-secondary btn-sm btn-icon" disabled={page === totalPages} onClick={() => setPage(page + 1)} aria-label="Next page">
                  <ChevronRight className="h-4 w-4" aria-hidden />
                </button>
              </nav>
            </div>
          )}
        </section>

        {/* Side: assigned + activity */}
        <div className="min-w-0 space-y-8">
          <section aria-labelledby="mine-title">
            <PanelHeader id="mine-title" title="Assigned to you" count={myTasks.length} />
            <div className={PANEL}>
              {myTasks.length === 0 ? (
                <EmptyState title="Nothing claimed" hint="Claim a task in an incident room and it shows up here." />
              ) : (
                <ul className="divide-y divide-border">
                  {myTasks.map(({ task, incident }) => (
                    <li key={task.id}>
                      <Link
                        href={`/incidents/${incident.id}`}
                        className={`${severityOf(incident.severity).spine} row-link block px-4 py-3`}
                      >
                        <p className="text-sm font-medium text-foreground">{task.title}</p>
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">
                          <span className="font-mono">{shortId(incident.id)}</span> · {incident.title}
                        </p>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          <section aria-labelledby="activity-title">
            <PanelHeader id="activity-title" title="Recent activity" />
            <div className={PANEL}>
              {activity.length === 0 ? (
                <EmptyState title="No recent activity" hint="Events from your incidents appear here." />
              ) : (
                <ul className="divide-y divide-border">
                  {activity.map(({ event, incident }) => (
                    <li key={event.id}>
                      <Link href={`/incidents/${incident.id}`} className="row-link block px-4 py-2.5">
                        <p className="text-sm text-foreground">
                          {EVENT_LABELS[event.type] ?? event.type}
                          <span className="text-muted-foreground">{event.actor ? ` · ${event.actor.name}` : ""}</span>
                        </p>
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">
                          {incident.title} · <time dateTime={event.createdAt}>{timeAgo(event.createdAt, now)}</time>
                        </p>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </div>
      </div>

      {/* Distribution */}
      <div className="grid gap-8 lg:grid-cols-2">
        <section aria-labelledby="week-title">
          <PanelHeader id="week-title" title="Declared this week">
            <span>Last 7 days</span>
          </PanelHeader>
          <div className={`${PANEL} p-5`}>
            <ul className="grid h-36 grid-cols-7 items-end gap-3">
              {days.map((d, i) => (
                <li key={d.toISOString()} className="flex h-full flex-col items-center justify-end gap-1.5">
                  <span className="tnum text-xs text-muted-foreground">
                    <span className="sr-only">{d.toLocaleDateString("en-US", { weekday: "long" })}: </span>
                    {weekCounts[i]}
                  </span>
                  <span
                    aria-hidden
                    className="w-full rounded-t-[3px] bg-primary"
                    style={{ height: `${Math.max(weekCounts[i] > 0 ? 6 : 2, (weekCounts[i] / maxWeek) * 100)}%`, opacity: weekCounts[i] > 0 ? 1 : 0.25 }}
                  />
                </li>
              ))}
            </ul>
            <ul aria-hidden className="mt-2 grid grid-cols-7 gap-3 text-center text-xs text-muted-foreground">
              {days.map((d) => (
                <li key={d.toISOString()}>{d.toLocaleDateString("en-US", { weekday: "short" })}</li>
              ))}
            </ul>
          </div>
        </section>

        <section aria-labelledby="sev-title">
          <PanelHeader id="sev-title" title="By severity">
            <span>{incidents.length} total</span>
          </PanelHeader>
          <ul className={`${PANEL} space-y-4 p-5`}>
            {sevCounts.map(({ sev, count }) => (
              <li key={sev} className="grid grid-cols-[3.5rem_minmax(0,1fr)_2rem] items-center gap-3">
                <span className="text-sm font-medium text-foreground">{SEVERITY[sev].label}</span>
                <span aria-hidden className="h-2 overflow-hidden rounded-[2px] bg-elevated">
                  <span className={`block h-full rounded-[2px] ${SEVERITY[sev].bar}`} style={{ width: `${(count / maxSev) * 100}%` }} />
                </span>
                <span className="tnum text-right text-sm text-muted-foreground">{count}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}

// One cell of the key-figures band. The parent supplies the 1px rule via gap + bg-border.
function Figure({ label, value, note, tone }: { label: string; value: string; note: string; tone?: string }) {
  return (
    <div className="min-w-0 bg-surface px-5 py-4">
      <dt className="label-xs">{label}</dt>
      <dd className={`tnum mt-1 text-3xl font-semibold leading-none ${tone ?? "text-foreground"}`}>{value}</dd>
      <dd className="mt-2 truncate text-xs text-muted-foreground">{note}</dd>
    </div>
  );
}

function IncidentRow({ incident, now }: { incident: Incident; now: number }) {
  const sev = severityOf(incident.severity);
  const finished = isFinished(incident);
  const endMs = finished && incident.resolvedAt ? new Date(incident.resolvedAt).getTime() : now;

  return (
    <li>
      <Link href={`/incidents/${incident.id}`} className={`${sev.spine} row-link block px-4 py-3.5`}>
        <div className="flex flex-wrap items-center gap-2">
          <SeverityChip severity={incident.severity} />
          <StatusPill status={incident.status} />
          <span className="ml-auto font-mono text-xs text-muted-foreground">{shortId(incident.id)}</span>
        </div>
        <h3 className="title-section mt-2 text-foreground">{incident.title}</h3>
        {incident.description && (
          <p className="mt-0.5 line-clamp-1 text-sm text-muted-foreground">{incident.description}</p>
        )}
        <div className="mt-2.5 flex items-center justify-between gap-3 text-xs text-muted-foreground">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex -space-x-1.5">
              {incident.responders.slice(0, 4).map((r) => (
                <span key={r.userId} className="rounded-md ring-2 ring-surface">
                  <Avatar name={r.user?.name} size="sm" />
                </span>
              ))}
            </span>
            <span className="truncate">
              {plural(incident.responders.length, "responder", "responders")} ·{" "}
              {plural(incident.tasks.length, "task", "tasks")}
            </span>
          </div>
          <span className="tnum shrink-0 font-mono">
            {finished ? "Lasted " : "Open "}
            {elapsedSince(incident.createdAt, endMs)}
          </span>
        </div>
      </Link>
    </li>
  );
}