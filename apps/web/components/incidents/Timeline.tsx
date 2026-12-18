import { TimelineEvent } from "@/lib/api";
import { PANEL } from "@/components/ui/kit";

export const EVENT_LABELS: Record<string, string> = {
  "incident.created": "Incident created",
  "incident.status_changed": "Status changed",
  "responder.joined": "Responder joined",
  "responder.added": "Responder added",
  "task.created": "Task created",
  "task.claimed": "Task claimed",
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
function detailOf(event: TimelineEvent): string | null {
  const p = event.payload;
  if (!p) return null;

  switch (event.type) {
    case "incident.created":
      return p.title ? String(p.title) : null;
    case "incident.status_changed":
      return p.note ? `${p.from} → ${p.to}: ${p.note}` : `${p.from} → ${p.to}`;
    case "responder.added":
      // actor = who added them, payload.name = who was added
      return p.name ? `Added ${p.name}` : null;
    case "task.created":
    case "task.claimed":
      return p.title ? String(p.title) : null;
    case "decision.created":
      return p.decisionText ? String(p.decisionText) : null;
    default:
      return null;
  }
}

interface Props {
  events: TimelineEvent[];
}

export function Timeline({ events }: Props) {
  return (
    <div className={`${PANEL} p-5`}>
      {events.length === 0 ? (
        <p className="py-4 text-center text-sm text-muted-foreground">No events yet</p>
      ) : (
        <ol className="space-y-5">
          {events.map((event, i) => {
            const detail = detailOf(event);
            // Events are oldest-first, so the newest is the LAST one
            const isLatest = i === events.length - 1;
            const isLast = i === events.length - 1;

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
      )}
    </div>
  );
}
