// TaskList.tsx
// Investigation tasks. Shows who owns what, handles claim conflicts.

"use client";

import { useState } from "react";
import { Check, Plus } from "lucide-react";
import { ClaimResult, Responder, Task } from "@/lib/api";
import { PANEL, PanelHeader } from "@/components/ui/kit";

interface Props {
  tasks: Task[];
  responders: Responder[];
  currentUserId: string | undefined;
  onClaimTask: (taskId: string) => Promise<ClaimResult>;
  onCompleteTask: (taskId: string) => Promise<void>;
  onCreateTask: (title: string) => Promise<void>;
}

// "just now", "20 seconds ago", "3 min ago"
function timeAgo(dateString: string | null) {
  if (!dateString) return "a moment ago";
  const secs = Math.max(0, Math.floor((Date.now() - new Date(dateString).getTime()) / 1000));
  if (secs < 10) return "just now";
  if (secs < 60) return `${secs} seconds ago`;
  const mins = Math.floor(secs / 60);
  if (mins < 60) return `${mins} min ago`;
  return `${Math.floor(mins / 60)}h ago`;
}

function taskOwnerName(task: Task, responders: Responder[]) {
  return (
    task.claimer?.name ??
    responders.find((responder) => responder.userId === task.claimedBy)?.user.name ??
    "Unknown responder"
  );
}

export function TaskList({ tasks, responders, currentUserId, onClaimTask, onCompleteTask, onCreateTask }: Props) {
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [adding, setAdding] = useState(false);
  const [showForm, setShowForm] = useState(false);

  const done = tasks.filter((t) => t.status === "COMPLETED").length;
  const inProgress = tasks.filter((t) => t.status === "CLAIMED").length;
  const unclaimed = tasks.filter((t) => t.status === "UNCLAIMED").length;

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    setAdding(true);
    try {
      await onCreateTask(newTaskTitle.trim());
      setNewTaskTitle("");
      setShowForm(false);
    } catch (err) {
      console.error("Failed to create task:", err);
    } finally {
      setAdding(false);
    }
  }

  return (
    <section aria-labelledby="tasks-title">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h2 id="tasks-title" className="text-sm font-semibold text-foreground">
          Investigation
        </h2>
        <div className="flex items-center gap-4 text-xs text-muted-foreground">
          <span className="tnum">
            <span className={unclaimed > 0 ? "font-medium text-foreground" : ""}>{unclaimed} unclaimed</span>
            {" · "}
            {inProgress} in progress{" · "}
            {done} done
          </span>
          <button
            onClick={() => setShowForm(!showForm)}
            aria-expanded={showForm}
            className="inline-flex min-h-11 items-center gap-1 rounded-md px-2 font-medium text-primary hover:bg-accent hover:underline"
          >
            <Plus className="h-4 w-4" aria-hidden />
            Add task
          </button>
        </div>
      </div>

      <div className={`${PANEL} overflow-hidden`}>
        {showForm && (
          <form onSubmit={handleCreate} className="flex flex-wrap gap-2 border-b border-border bg-elevated p-3">
            <label htmlFor="new-task" className="sr-only">
              Task title
            </label>
            <input
              id="new-task"
              type="text"
              value={newTaskTitle}
              onChange={(e) => setNewTaskTitle(e.target.value)}
              placeholder="e.g. Check database connection pool"
              autoFocus
              className="field min-w-0 flex-1 basis-56"
            />
            <button type="submit" disabled={adding || !newTaskTitle.trim()} className="btn btn-primary">
              <Plus className="h-4 w-4" aria-hidden />
              {adding ? "Adding..." : "Add task"}
            </button>
            <button type="button" onClick={() => setShowForm(false)} className="btn btn-ghost">
              Cancel
            </button>
          </form>
        )}

        {tasks.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-muted-foreground">
            No tasks yet. Add one to start investigating.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {tasks.map((task) => (
              <TaskCard
                key={task.id}
                task={task}
                responders={responders}
                currentUserId={currentUserId}
                onClaim={onClaimTask}
                onComplete={onCompleteTask}
              />
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

function TaskCard({
  task,
  responders,
  currentUserId,
  onClaim,
  onComplete,
}: {
  task: Task;
  responders: Responder[];
  currentUserId: string | undefined;
  onClaim: Props["onClaimTask"];
  onComplete: Props["onCompleteTask"];
}) {
  const [busy, setBusy] = useState(false);

  // Set when we lose a claim race. Explains exactly what happened.
  const [conflict, setConflict] = useState<{ name: string; claimedAt: string | null } | null>(null);

  const isUnclaimed = task.status === "UNCLAIMED";
  const isClaimed = task.status === "CLAIMED";
  const isDone = task.status === "COMPLETED";
  const isMine = task.claimedBy === currentUserId;
  const ownerName = taskOwnerName(task, responders);

  async function handleClaim() {
    setBusy(true);
    setConflict(null);
    try {
      const result = await onClaim(task.id);
      if (result.outcome === "conflict") {
        setConflict({
          name: taskOwnerName(result.task, responders),
          claimedAt: result.task.claimedAt,
        });
      }
      // On success the "task:claimed" event updates the store for everyone
    } catch (err) {
      console.error("Claim failed:", err);
    } finally {
      setBusy(false);
    }
  }

  async function handleComplete() {
    setBusy(true);
    try {
      await onComplete(task.id);
    } catch (err) {
      console.error("Complete failed:", err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className={isClaimed && isMine ? "bg-primary/5" : undefined}>
      <div className="grid grid-cols-[1.25rem_minmax(0,1fr)] items-start gap-x-3 gap-y-2 px-4 py-3 sm:flex sm:items-center">
        {/* Marker: done = check, in progress = filled ring, unclaimed = empty ring */}
        <span className="flex h-5 w-5 shrink-0 items-center justify-center" aria-hidden>
          {isDone ? (
            <Check className="h-4 w-4 text-ok" />
          ) : isClaimed ? (
            <span className="flex h-4 w-4 items-center justify-center rounded-full border-2 border-primary">
              <span className="h-1.5 w-1.5 rounded-full bg-primary" />
            </span>
          ) : (
            <span className="h-4 w-4 rounded-full border-2 border-input" />
          )}
        </span>

        <div className="min-w-0 flex-1">
          <p className={`text-sm ${isDone ? "text-muted-foreground line-through" : "font-medium text-foreground"}`}>
            {task.title}
          </p>
          {isUnclaimed && <p className="mt-0.5 text-xs text-muted-foreground">Nobody is on this yet</p>}
          {isClaimed && (
            <p className={`mt-0.5 text-xs ${isMine ? "font-medium text-primary" : "text-muted-foreground"}`}>
              {isMine ? "You are investigating this" : `${ownerName} is investigating this`}
            </p>
          )}
          {isDone && <p className="mt-0.5 text-xs text-muted-foreground">Done by {ownerName}</p>}
        </div>

        {isUnclaimed && (
          <button onClick={handleClaim} disabled={busy} className="btn btn-secondary btn-sm col-start-2 w-full shrink-0 sm:col-auto sm:w-auto">
            {busy ? "Claiming..." : "Claim"}
          </button>
        )}

        {/* Only the owner sees this. The server enforces it too. */}
        {isClaimed && isMine && (
          <button onClick={handleComplete} disabled={busy} className="btn btn-ok btn-sm col-start-2 w-full shrink-0 sm:col-auto sm:w-auto">
            {busy ? "Saving..." : "Mark done"}
          </button>
        )}
      </div>

      {conflict && (
        <div
          role="status"
          className="mx-4 mb-3 ml-12 rounded-md border border-primary/30 bg-primary/10 px-3 py-2 text-xs text-foreground"
        >
          <strong className="font-semibold">Task already claimed</strong>
          <br />
          {conflict.name} claimed this task {timeAgo(conflict.claimedAt)}. The workspace has been synchronized.
        </div>
      )}
    </li>
  );
}

// Re-exported so pages can keep one import for panel headings if they need it
export { PanelHeader };
