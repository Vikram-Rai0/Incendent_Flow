// components/incidents/DecisionLog.tsx
// Log of important decisions made during the incident
// Separate from comments: decisions are structured and permanent

"use client";

import { useState } from "react";
import { Decision } from "@/lib/api";
import { PANEL } from "@/components/ui/kit";

interface Props {
  decisions: Decision[];
  onLogDecision: (decisionText: string, reason: string) => Promise<void>;
}

function formatTime(dateString: string) {
  return new Date(dateString).toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export function DecisionLog({ decisions, onLogDecision }: Props) {
  const [showForm, setShowForm] = useState(false);
  const [decisionText, setDecisionText] = useState("");
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(false);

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
      <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-3">
        <p className="text-sm text-muted-foreground">What was decided, and why. Permanent once logged.</p>
        <button
          onClick={() => setShowForm(!showForm)}
          aria-expanded={showForm}
          className="shrink-0 text-sm font-medium text-primary hover:underline"
        >
          Log decision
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
        <ul className="divide-y divide-border">
          {decisions.map((decision) => (
            <li key={decision.id} className="spine spine-sev4 px-5 py-4" style={{ ["--spine" as string]: "var(--primary)" }}>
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
      )}
    </div>
  );
}
