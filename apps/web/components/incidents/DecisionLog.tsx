// components/incidents/DecisionLog.tsx
// Log of important decisions made during the incident
// Separate from comments: decisions are structured and permanent

"use client";

import { useEffect, useState } from "react";
import { ChevronDown, Plus } from "lucide-react";
import { Decision } from "@/lib/api";
import { PANEL } from "@/components/ui/kit";

const INITIAL_VISIBLE = 5;
const SHOW_MORE_COUNT = 5;

interface Props {
  decisions: Decision[];
  onLogDecision: (decisionText: string, reason: string) => Promise<void>;
  highlightDecisionId?: string | null;
}

function formatTime(dateString: string) {
  return new Date(dateString).toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export function DecisionLog({ decisions, onLogDecision, highlightDecisionId }: Props) {
  const [showForm, setShowForm] = useState(false);
  const [decisionText, setDecisionText] = useState("");
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(false);
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE);
  const [highlightedDecisionId, setHighlightedDecisionId] = useState<string | null>(null);
  const visibleDecisions = decisions.slice(-visibleCount);
  const highlightIndex = highlightDecisionId
    ? decisions.findIndex((decision) => decision.id === highlightDecisionId)
    : -1;

  useEffect(() => {
    if (!highlightDecisionId || highlightIndex < 0) return;

    setVisibleCount((count) => Math.max(count, INITIAL_VISIBLE, decisions.length - highlightIndex));
    setHighlightedDecisionId(highlightDecisionId);

    const frame = window.requestAnimationFrame(() => {
      document.getElementById(`incident-decision-${highlightDecisionId}`)?.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
        block: "center",
      });
    });

    return () => window.cancelAnimationFrame(frame);
  }, [decisions.length, highlightDecisionId, highlightIndex]);

  useEffect(() => {
    if (!highlightedDecisionId) return;

    const timeout = window.setTimeout(() => setHighlightedDecisionId(null), 1000);
    return () => window.clearTimeout(timeout);
  }, [highlightedDecisionId]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!decisionText.trim() || !reason.trim()) return;
    setLoading(true);
    try {
      await onLogDecision(decisionText.trim(), reason.trim());
      setDecisionText("");
      setReason("");
      setShowForm(false);
    } catch (err) {
      console.error("Failed to log decision:", err);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className={PANEL}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3 sm:px-5">
        <p className="min-w-32 flex-1 text-sm text-muted-foreground">What was decided, and why. Permanent once logged.</p>
        <button
          onClick={() => setShowForm(!showForm)}
          aria-expanded={showForm}
          className="inline-flex min-h-11 shrink-0 items-center rounded-md px-2 text-sm font-medium text-primary hover:bg-accent hover:underline"
        >
          <span className="inline-flex items-center gap-1">
            <Plus className="h-4 w-4" aria-hidden />
            Log decision
          </span>
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className="space-y-2 border-b border-border bg-elevated p-4">
          <label htmlFor="decision-text" className="sr-only">
            Decision
          </label>
          <input
            id="decision-text"
            type="text"
            value={decisionText}
            onChange={(e) => setDecisionText(e.target.value)}
            placeholder="Decision (e.g. Rollback deployment v2.8.1)"
            className="field"
          />
          <label htmlFor="decision-reason" className="sr-only">
            Reason
          </label>
          <textarea
            id="decision-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Reason (e.g. Latency increased after deployment)"
            rows={2}
            className="field resize-none"
          />
          <div className="flex gap-2">
            <button type="submit" disabled={loading || !decisionText.trim() || !reason.trim()} className="btn btn-primary">
              <Plus className="h-4 w-4" aria-hidden />
              {loading ? "Logging..." : "Log decision"}
            </button>
            <button type="button" onClick={() => setShowForm(false)} className="btn btn-ghost">
              Cancel
            </button>
          </div>
        </form>
      )}

      {decisions.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-muted-foreground">No decisions logged yet</p>
      ) : (
        <div className="flex h-96 flex-col">
          <ul className="min-h-0 flex-1 divide-y divide-border overflow-y-auto">
            {visibleDecisions.map((decision) => (
              <li
                key={decision.id}
                id={`incident-decision-${decision.id}`}
                className={`spine spine-sev4 px-5 py-4 ${
                  highlightedDecisionId === decision.id
                    ? "rounded-md bg-primary/10 ring-1 ring-inset ring-primary/40"
                    : ""
                }`}
                style={{ ["--spine" as string]: "var(--primary)" }}
              >
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm font-semibold text-foreground">{decision.decisionText}</p>
                  <time
                    dateTime={decision.createdAt}
                    className="tnum shrink-0 font-mono text-xs text-muted-foreground"
                  >
                    {formatTime(decision.createdAt)}
                  </time>
                </div>
                <p className="mt-1 text-sm text-muted-foreground">{decision.reason}</p>
                <p className="mt-2 text-xs text-muted-foreground">
                  {decision.author?.name ? `${decision.author.name} · ` : ""}
                  <span className="capitalize">{String(decision.status).toLowerCase()}</span>
                </p>
              </li>
            ))}
          </ul>
          {decisions.length > visibleCount && (
            <button
              type="button"
              onClick={() => setVisibleCount((count) => Math.min(count + SHOW_MORE_COUNT, decisions.length))}
              className="flex min-h-11 w-full shrink-0 items-center justify-center gap-1 border-t border-border bg-surface text-sm font-medium text-primary hover:bg-accent"
            >
              View more ({decisions.length - visibleCount} older)
              <ChevronDown className="h-4 w-4" aria-hidden />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
