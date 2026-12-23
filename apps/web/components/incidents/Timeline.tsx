import type { ReactNode } from "react";
import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { TimelineEvent } from "@/lib/api";
import { incidentStatusColorClass, PANEL } from "@/components/ui/kit";
import { isIncidentStatus, STATUS_LABELS } from "@/lib/statemachine";

const INITIAL_VISIBLE = 12;
const SHOW_MORE_COUNT = 5;

export const EVENT_LABELS: Record<string, string> = {
  "incident.created": "Incident created",
  "incident.updated": "Incident updated",
  "incident.status_changed": "Status changed",
  "incident.archived": "Incident archived",
  "incident.restored": "Incident restored",
  "responder.joined": "Responder joined",
  "responder.added": "Responder added",
  "responder.removed": "Responder removed",
  "task.created": "Task created",
  "task.claimed": "Task claimed",
  "task.unclaimed": "Task unclaimed",
  "task.completed": "Task completed",
  "decision.created": "Decision logged",
  "comment.created": "Comment posted",
};

function formatTime(dateString: string) {
  return new Date(dateString).toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

// The extra detail line shown under an event, depending on its type
function detailOf(event: TimelineEvent): ReactNode | null {
  const p = event.payload;
  if (!p) return null;

  switch (event.type) {
    case "incident.created":
      return p.title ? String(p.title) : null;
    case "incident.status_changed": {
      const from = typeof p.from === "string" ? p.from : "Unknown";
      const to = typeof p.to === "string" ? p.to : "Unknown";
      return (
        <>
          <StatusText status={from} /> → <StatusText status={to} />
          {p.note ? `: ${String(p.note)}` : null}
        </>
      );
    }
    case "responder.added":
      // actor = who added them, payload.name = who was added
      return p.name ? `Added ${p.name}` : null;
    case "responder.removed":
      return p.name ? `Removed ${p.name}` : null;
    case "task.created":
    case "task.claimed":
    case "task.unclaimed":
      return p.title ? String(p.title) : null;
    case "decision.created":
      return p.decisionText ? String(p.decisionText) : null;
    default:
      return null;
  }
}

function StatusText({ status }: { status: string }) {
  if (!isIncidentStatus(status)) {
    return <span className="text-muted-foreground">{status}</span>;
  }
  return (
    <span className={`status-text ${incidentStatusColorClass(status)}`}>
      {STATUS_LABELS[status]}
    </span>
  );
}

interface Props {
  events: TimelineEvent[];
}

export function Timeline({ events }: Props) {
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE);
  const visibleEvents = events.slice(-visibleCount);

  return (
    <div className={`${PANEL} flex h-[calc(100dvh-12rem)] min-h-96 flex-col overflow-hidden p-5 lg:h-full lg:min-h-0`}>
      {events.length === 0 ? (
        <p className="py-4 text-center text-sm text-muted-foreground">No events yet</p>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 overflow-y-auto">
            <ol className="space-y-5">
              {visibleEvents.map((event, i) => {
                const detail = detailOf(event);
                const isLatest = i === visibleEvents.length - 1;
                const isLast = i === visibleEvents.length - 1;

                return (
                  <li key={event.id} className="relative grid grid-cols-[3rem_1rem_minmax(0,1fr)] gap-x-3">
                    <time
                      dateTime={event.createdAt}
                      className="tnum pt-0.5 text-right font-mono text-xs text-muted-foreground"
                    >
                      {formatTime(event.createdAt)}
                    </time>

                    {/* Rail: a dot per event, joined by a line */}
                    <span aria-hidden className="relative flex justify-center">
                      {!isLast && <span className="absolute left-1/2 top-3 -bottom-5 w-px -translate-x-1/2 bg-border" />}
                      <span
                        className={`relative mt-1.5 h-2 w-2 rounded-full ${
                          isLatest ? "bg-primary ring-4 ring-primary/20" : "bg-input"
                        }`}
                      />
                    </span>

                    <div className="min-w-0">
                      <p className={`text-sm ${isLatest ? "font-semibold" : "font-medium"} text-foreground`}>
                        {EVENT_LABELS[event.type] ?? event.type}
                      </p>
                      {detail && <p className="mt-0.5 break-words text-sm text-muted-foreground">{detail}</p>}
                      {event.actor && (
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {event.actor.name}
                          <span className="mx-1.5" aria-hidden>
                            /
                          </span>
                          {event.actor.role}
                        </p>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
          {events.length > visibleCount && (
            <button
              type="button"
              onClick={() => setVisibleCount((count) => Math.min(count + SHOW_MORE_COUNT, events.length))}
              className="mt-3 flex min-h-11 w-full shrink-0 items-center justify-center gap-1 border-t border-border bg-surface text-sm font-medium text-primary hover:bg-accent"
            >
              View more ({events.length - visibleCount} older)
              <ChevronDown className="h-4 w-4" aria-hidden />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
