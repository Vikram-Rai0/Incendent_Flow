// Status display and the controls that move an incident through its lifecycle.
// The server decides which moves are legal; this file only shows and requests them.

"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { ChevronRight, MoreHorizontal } from "lucide-react";
import { Incident } from "@/lib/api";
import { incidentStatusColorClass } from "@/components/ui/kit";
import {
  getAllowedTransitions,
  IncidentStatus,
  STATUS_LABELS,
  STATUS_ORDER,
} from "@/lib/statemachine";

// Is the target status earlier in the flow than the current status?
function isBackward(from: IncidentStatus, to: IncidentStatus) {
  return STATUS_ORDER.indexOf(to) < STATUS_ORDER.indexOf(from);
}

// Compact status: the label plus seven color-coded ticks showing lifecycle progress.
export function StatusPill({ status }: { status: Incident["status"] }) {
  const index = STATUS_ORDER.indexOf(status);
  return (
    <span className={`badge badge-status gap-2 ${incidentStatusColorClass(status)}`}>
      {STATUS_LABELS[status] ?? status}
      <span aria-hidden className="flex gap-px">
        {STATUS_ORDER.map((s, i) => (
          <span
            key={s}
            className={`h-2.5 w-[3px] rounded-[1px] ${
              i <= index ? `status-fill ${incidentStatusColorClass(s)}` : "bg-border"
            }`}
          />
        ))}
      </span>
    </span>
  );
}

// The signature element of the room: the whole lifecycle as one rail.
export function StatusRail({ status }: { status: Incident["status"] }) {
  const index = STATUS_ORDER.indexOf(status);
  return (
    <div>
      <ol className="flex gap-1" aria-label="Incident lifecycle">
        {STATUS_ORDER.map((s, i) => {
          const passed = i < index;
          const current = i === index;
          return (
            <li
              key={s}
              aria-current={current ? "step" : undefined}
              className={`${current ? "flex-[1.4]" : "flex-1"} min-w-fit`}
            >
              <span
                className={`block h-1.5 rounded-[2px] ${
                  current || passed ? `status-fill ${incidentStatusColorClass(s)}` : "bg-border"
                }`}
              />
              {/* Hidden labels stay available to screen readers on small screens */}
              <span
                className={`whitespace-nowrap text-xs ${
                  current
                    ? "mt-1.5 block font-semibold text-foreground"
                    : "sr-only text-muted-foreground sm:not-sr-only sm:mt-1.5 sm:block"
                }`}
              >
                {STATUS_LABELS[s]}
              </span>
            </li>
          );
        })}
      </ol>
      <p className="meta mt-1 sm:hidden">
        Step {index + 1} of {STATUS_ORDER.length}
      </p>
    </div>
  );
}

interface ActionsProps {
  status: Incident["status"];
  onTransition: (newStatus: string, note?: string) => Promise<void>;
}

export function StatusActions({ status, onTransition }: ActionsProps) {
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Resolving needs a written explanation, so we ask for it first
  const [resolveOpen, setResolveOpen] = useState(false);
  const [note, setNote] = useState("");

  // Focus management (display only)
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  // Move focus into the menu when it opens
  useEffect(() => {
    if (open) {
      menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]:not(:disabled)')?.focus();
    }
  }, [open]);

  // Always derive fresh from status, never from stale props
  const transitions = getAllowedTransitions(status as IncidentStatus);

  if (transitions.length === 0) return null;

  const next = transitions.find((s) => !isBackward(status, s));

  async function run(target: string, resolutionNote?: string) {
    setOpen(false);
    setError(null);
    setLoading(true);
    try {
      await onTransition(target, resolutionNote);
      setResolveOpen(false);
      setNote("");
    } catch (err) {
      // The server's explanation, e.g. "The status was just changed by someone else"
      setError(err instanceof Error ? err.message : "Could not change status");
    } finally {
      setLoading(false);
    }
  }

  // Resolving opens the dialog. Every other status goes straight through.
  function choose(target: string) {
    setOpen(false);
    if (target === "RESOLVED") {
      setError(null);
      setResolveOpen(true);
    } else {
      run(target);
    }
  }

  function closeResolve() {
    setResolveOpen(false);
    triggerRef.current?.focus();
  }

  // Arrow keys move through the menu, Escape closes it and returns focus
  function onMenuKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const items = Array.from(
      menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not(:disabled)') ?? []
    );
    if (items.length === 0) return;
    const i = items.indexOf(document.activeElement as HTMLElement);
    if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      items[(i + 1) % items.length].focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      items[(i - 1 + items.length) % items.length].focus();
    } else if (e.key === "Home") {
      e.preventDefault();
      items[0].focus();
    } else if (e.key === "End") {
      e.preventDefault();
      items[items.length - 1].focus();
    } else if (e.key === "Tab") {
      setOpen(false);
    }
  }

  // Keeps Tab inside the dialog while it is open; Escape closes it
  function onDialogKeyDown(e: KeyboardEvent<HTMLFormElement>) {
    if (e.key === "Escape") {
      e.preventDefault();
      closeResolve();
      return;
    }
    if (e.key !== "Tab") return;
    const focusable = Array.from(
      e.currentTarget.querySelectorAll<HTMLElement>("textarea, button:not(:disabled)")
    );
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  return (
    <div className="relative flex flex-wrap items-center justify-end gap-2">
      {error && !resolveOpen && (
        <span role="alert" className="field-error w-full text-right sm:w-auto sm:max-w-60">
          {error}
        </span>
      )}

      {next && (
        <button
          onClick={() => choose(next)}
          disabled={loading}
          aria-busy={loading}
          className={`btn btn-status ${incidentStatusColorClass(next)}`}
        >
          {`Move to ${STATUS_LABELS[next]}`}
          <ChevronRight className="h-4 w-4" aria-hidden />
        </button>
      )}

      <div className="relative">
        <button
          ref={triggerRef}
          onClick={() => setOpen((o) => !o)}
          aria-label="More transitions"
          aria-haspopup="menu"
          aria-expanded={open}
          className="btn btn-secondary btn-icon"
        >
          <MoreHorizontal className="h-4 w-4" aria-hidden />
        </button>

        {open && (
          <>
            <button
              aria-hidden
              tabIndex={-1}
              className="fixed inset-0 z-10 cursor-default"
              onClick={() => setOpen(false)}
            />
            <div
              ref={menuRef}
              role="menu"
              aria-label="Change status"
              onKeyDown={onMenuKeyDown}
              className="absolute right-0 top-full z-20 mt-1.5 w-52 rounded-xl border border-border bg-popover py-1 shadow-pop"
            >
              {transitions.map((target) => {
                const back = isBackward(status, target);
                return (
                  <button
                    key={target}
                    role="menuitem"
                    onClick={() => choose(target)}
                    disabled={loading}
                    className={`flex min-h-11 w-full items-center gap-2 px-3 text-left text-sm hover:bg-accent focus-visible:bg-accent focus-visible:outline-offset-[-2px] disabled:opacity-50 ${
                      back
                        ? "text-muted-foreground hover:text-foreground focus-visible:text-foreground"
                        : "text-foreground"
                    }`}
                  >
                    <span aria-hidden>{back ? "←" : "→"}</span>
                    <span
                      aria-hidden
                      className={`h-2 w-2 shrink-0 rounded-full status-fill ${incidentStatusColorClass(target)}`}
                    />
                    {back ? `Back to ${STATUS_LABELS[target]}` : STATUS_LABELS[target]}
                  </button>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Resolve dialog */}
      {resolveOpen && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-background/80 p-4">
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby="resolve-title"
            onKeyDown={onDialogKeyDown}
            onSubmit={(e) => {
              e.preventDefault();
              run("RESOLVED", note.trim());
            }}
            className="max-h-[calc(100dvh-2rem)] w-full max-w-md space-y-3 overflow-y-auto rounded-xl border border-border bg-popover p-5 shadow-pop"
          >
            <h2 id="resolve-title" className="text-base font-semibold text-foreground">
              Resolve incident
            </h2>
            <p className="text-sm text-muted-foreground">
              Describe how it was resolved. This becomes part of the permanent incident record.
            </p>
            <label htmlFor="resolve-note" className="sr-only">
              Resolution note
            </label>
            <textarea
              id="resolve-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Rolled back v2.8.1; connection pool recovered within 3 minutes"
              rows={4}
              autoFocus
              aria-describedby="resolve-help"
              className="field resize-none"
            />
            <p id="resolve-help" className="field-hint tnum">
              {note.trim().length < 10
                ? `${10 - note.trim().length} more characters needed`
                : "Ready to resolve"}
            </p>
            {error && (
              <div role="alert" className="alert alert-danger">
                {error}
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={closeResolve} className="btn btn-ghost">
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading || note.trim().length < 10}
                aria-busy={loading}
                className={`btn btn-status ${incidentStatusColorClass("RESOLVED")}`}
              >
                Resolve incident
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}