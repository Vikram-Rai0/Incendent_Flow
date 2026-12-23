// app/incidents/[id]/page.tsx
// Incident room - live view of one incident
// Route: /incidents/[id]

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { useIncidentRoom } from "@/hooks/useIncidentRoom";
import { TaskList } from "@/components/incidents/TaskList";
import { CommentThread } from "@/components/incidents/CommentThread";
import { DecisionLog } from "@/components/incidents/DecisionLog";
import { Timeline } from "@/components/incidents/Timeline";
import { ResponderPanel } from "@/components/incidents/ResponderPanel";
import { PresenceBar } from "@/components/incidents/PresenceBar";
import { StatusRail, StatusActions } from "@/components/incidents/StatusBadge";
import { PostIncidentSummary } from "@/components/incidents/PostIncidentSummary";
import { incidentSpine, PANEL, SeverityChip, elapsedSince, shortId } from "@/components/ui/kit";

const ELLIPSIS = "\u2026";

const TABS = [
  { id: "timeline", label: "Timeline" },
  { id: "decisions", label: "Decisions" },
  { id: "summary", label: "Summary" },
] as const;
type Tab = (typeof TABS)[number]["id"];

function formatStamp(iso: string) {
  return new Date(iso).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export default function IncidentRoomPage() {
  const params = useParams();
  const incidentId = params.id as string;
  const searchParams = useSearchParams();
  const focus = searchParams.get("focus");
  const notificationEventId = searchParams.get("event");
  const [tab, setTab] = useState<Tab>(() => (focus === "decision" ? "decisions" : "timeline"));
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (focus === "decision") setTab("decisions");
    else if (focus === "discussion" || focus === "incident") setTab("timeline");
  }, [focus]);

  // Keeps "open for" fresh while the room is open
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const {
    incident,
    onlineUsers,
    connectionStatus,
    accessError,
    currentUserId,
    transitionStatus,
    addResponder,
    claimTask,
    createTask,
    postComment,
    completeTask,
    logDecision,
  } = useIncidentRoom(incidentId);

  useEffect(() => {
    if (focus !== "discussion" || !incident) return;

    const frame = window.requestAnimationFrame(() => {
      document.getElementById("incident-discussion")?.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
        block: "center",
      });
    });

    return () => window.cancelAnimationFrame(frame);
  }, [focus, incident?.id]);

  if (accessError) {
    const messages = {
      forbidden: {
        title: "You don't have access to this incident",
        body: "Ask a responder on this incident to add you using your email address.",
      },
      notfound: {
        title: "Incident not found",
        body: "It may have been removed, or the link is wrong.",
      },
      error: {
        title: "Something went wrong",
        body: "We couldn't load this incident. Try refreshing the page.",
      },
    }[accessError];

    return (
      <div className="mx-auto max-w-sm py-16 text-center">
        <h1 className="mb-1.5 text-lg font-semibold text-foreground">{messages.title}</h1>
        <p className="mb-5 text-sm text-muted-foreground">{messages.body}</p>
        <Link href="/incidents" className="btn btn-secondary">
          <ArrowLeft className="h-4 w-4" aria-hidden /> Back to incidents
        </Link>
      </div>
    );
  }

  if (!incident) {
    return (
      <div className="flex items-center justify-center py-16">
        <p className="text-sm text-muted-foreground">Loading incident room{ELLIPSIS}</p>
      </div>
    );
  }

  const finished = incident.status === "RESOLVED" || incident.status === "CLOSED";
  const endMs = finished && incident.resolvedAt ? new Date(incident.resolvedAt).getTime() : now;
  const commander =
    incident.responders.find((r) => r.userId === incident.commanderId)?.user?.name ?? null;
  const notificationEvent = notificationEventId
    ? incident.timelineEvents.find((event) => event.id === notificationEventId)
    : undefined;
  const decisionText = notificationEvent?.payload?.decisionText;
  const matchingDecisions =
    notificationEvent?.type === "decision.created" && typeof decisionText === "string"
      ? incident.decisions
          .filter(
            (decision) =>
              decision.madeBy === notificationEvent.actorId && decision.decisionText === decisionText
          )
          .sort(
            (a, b) =>
              Math.abs(new Date(a.createdAt).getTime() - new Date(notificationEvent.createdAt).getTime()) -
              Math.abs(new Date(b.createdAt).getTime() - new Date(notificationEvent.createdAt).getTime())
          )
      : [];
  const highlightedDecisionId = matchingDecisions[0]?.id ?? null;
  const matchingComments =
    notificationEvent?.type === "comment.created"
      ? incident.comments
          .filter((comment) => comment.userId === notificationEvent.actorId)
          .sort(
            (a, b) =>
              Math.abs(new Date(a.createdAt).getTime() - new Date(notificationEvent.createdAt).getTime()) -
              Math.abs(new Date(b.createdAt).getTime() - new Date(notificationEvent.createdAt).getTime())
          )
      : [];
  const highlightedCommentId = matchingComments[0]?.id ?? null;

  return (
    <div className="mx-auto max-w-[1500px] lg:flex lg:h-[calc(100dvh-7.5rem)] lg:min-h-[calc(100dvh-7.5rem)] lg:flex-col">
      {/* Header: severity spine, identity, lifecycle and actions */}
      <header className={`${PANEL} ${incidentSpine(incident.severity, incident.status)} mb-5 p-4 sm:p-5`}>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <Link
            href="/incidents"
            className="inline-flex min-h-11 items-center gap-1 rounded-md px-2 text-sm text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> Incidents
          </Link>
          <span aria-hidden className="text-border">
            |
          </span>
          <span className="font-mono text-xs text-muted-foreground">{shortId(incidentId)}</span>
          <SeverityChip severity={incident.severity} showName />
          <span className="ml-auto">
            <ConnectionStatus status={connectionStatus} />
          </span>
        </div>

        <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-3xl">
            <h1 className="text-[1.5rem] font-semibold leading-tight text-foreground sm:text-[1.75rem]">
              {incident.title}
            </h1>
            {incident.description && (
              <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
                {incident.description}
              </p>
            )}
          </div>
          <StatusActions status={incident.status} onTransition={transitionStatus} />
        </div>

        <div className="mt-6">
          <StatusRail status={incident.status} />
        </div>

        {connectionStatus !== "live" && connectionStatus !== "connecting" && (
          <p
            role="status"
            className="alert alert-info mt-4"
          >
            {connectionStatus === "reconnecting"
              ? "Live updates paused. Reconnecting and fetching the latest state."
              : "Live connection lost. What you see may be out of date."}
          </p>
        )}
      </header>

      <div className="grid grid-cols-1 gap-6 lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,1fr)_minmax(300px,380px)]">
        {/* Main column: what needs doing, then the record */}
        <div className="min-w-0 space-y-6 lg:flex lg:min-h-0 lg:flex-col">
          <TaskList
            tasks={incident.tasks}
            responders={incident.responders}
            currentUserId={currentUserId}
            onClaimTask={claimTask}
            onCompleteTask={completeTask}
            onCreateTask={createTask}
          />

          <section aria-label="Incident record" className="lg:flex lg:min-h-0 lg:flex-1 lg:flex-col">
            <div role="tablist" aria-label="Incident record" className="mb-3 flex gap-1 border-b border-border">
              {TABS.map((t) => {
                const selected = tab === t.id;
                return (
                  <button
                    key={t.id}
                    role="tab"
                    id={`tab-${t.id}`}
                    aria-selected={selected}
                    aria-controls="record-panel"
                    onClick={() => setTab(t.id)}
                    className={`-mb-px min-h-11 border-b-2 px-3 text-sm font-medium transition-colors ${
                      selected
                        ? "border-primary text-foreground"
                        : "border-transparent text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {t.label}
                    {t.id === "decisions" && (
                      <span className="tnum ml-1.5 text-xs font-normal text-muted-foreground">
                        {incident.decisions.length}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div
              id="record-panel"
              role="tabpanel"
              aria-labelledby={`tab-${tab}`}
              className="lg:min-h-0 lg:flex-1"
            >
              {tab === "timeline" && <Timeline events={incident.timelineEvents} />}
              {tab === "decisions" && (
                <DecisionLog
                  decisions={incident.decisions}
                  onLogDecision={logDecision}
                  highlightDecisionId={highlightedDecisionId}
                />
              )}
              {tab === "summary" && <PostIncidentSummary incidentId={incidentId} status={incident.status} />}
            </div>
          </section>
        </div>

        {/* Side column: facts, people, conversation */}
        <div className="min-w-0 space-y-6 lg:self-start">
          <section aria-label="Incident details">
            <div className={`${PANEL} p-4`}>
              <PresenceBar
                responders={incident.responders}
                onlineUsers={onlineUsers}
                currentUserId={currentUserId}
              />
              <dl className="mt-4 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 border-t border-border pt-4 text-sm">
                <dt className="text-muted-foreground">Started</dt>
                <dd className="tnum text-right text-foreground">{formatStamp(incident.createdAt)}</dd>
                <dt className="text-muted-foreground">{finished ? "Lasted" : "Open for"}</dt>
                <dd className="tnum text-right font-mono text-foreground">
                  {elapsedSince(incident.createdAt, endMs)}
                </dd>
                {incident.resolvedAt && (
                  <>
                    <dt className="text-muted-foreground">Resolved</dt>
                    <dd className="tnum text-right text-foreground">{formatStamp(incident.resolvedAt)}</dd>
                  </>
                )}
                <dt className="text-muted-foreground">Commander</dt>
                <dd className="truncate text-right text-foreground">{commander ?? "Not assigned"}</dd>
              </dl>
            </div>
          </section>

          <ResponderPanel
            responders={incident.responders}
            tasks={incident.tasks}
            onlineUsers={onlineUsers}
            currentUserId={currentUserId}
            commanderId={incident.commanderId}
            onAddResponder={addResponder}
          />

          <CommentThread
            comments={incident.comments}
            currentUserId={currentUserId}
            onPostComment={postComment}
            highlightCommentId={highlightedCommentId}
          />
        </div>
      </div>
    </div>
  );
}

function ConnectionStatus({ status }: { status: string }) {
  const config =
    {
      live: { text: "Live", dot: "bg-ok presence-ping text-ok", tone: "text-ok" },
      reconnecting: { text: `Reconnecting${ELLIPSIS}`, dot: "bg-primary animate-pulse", tone: "text-primary" },
      disconnected: { text: "Disconnected", dot: "bg-destructive", tone: "text-destructive" },
      connecting: { text: `Connecting${ELLIPSIS}`, dot: "bg-muted-foreground animate-pulse", tone: "text-muted-foreground" },
    }[status] ?? { text: status, dot: "bg-muted-foreground", tone: "text-muted-foreground" };

  return (
    <span role="status" aria-live="polite" className={`inline-flex items-center gap-2 text-sm font-medium ${config.tone}`}>
      <span aria-hidden className={`h-2 w-2 rounded-full ${config.dot}`} />
      {config.text}
    </span>
  );
}
