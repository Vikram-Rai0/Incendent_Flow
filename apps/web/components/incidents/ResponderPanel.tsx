// ResponderPanel.tsx
// Everyone with access, who is online, and what each person is working on.
// "What they are working on" is DERIVED from claimed tasks, never typed in.

"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { Responder, Task } from "@/lib/api";
import { Avatar, PANEL, PanelHeader } from "@/components/ui/kit";

interface PresenceUser {
  userId: string;
  userName: string;
}

interface Props {
  responders: Responder[];
  tasks?: Task[];
  onlineUsers: PresenceUser[];
  currentUserId: string | undefined;
  commanderId?: string | null;
  onAddResponder: (email: string) => Promise<string>;
}

export function ResponderPanel({
  responders,
  tasks = [], // safe default: no tasks means nobody has a current task
  onlineUsers,
  currentUserId,
  commanderId,
  onAddResponder,
}: Props) {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ text: string; isError: boolean } | null>(null);

  const onlineIds = new Set(onlineUsers.map((u) => u.userId));
  function isOnline(userId: string) {
    return userId === currentUserId || onlineIds.has(userId);
  }

  // The task this person has claimed and not finished yet (if any)
  function currentTask(userId: string) {
    return tasks.find((t) => t.status === "CLAIMED" && t.claimedBy === userId);
  }

  // Online people first
  const sorted = [...responders].sort((a, b) => Number(isOnline(b.userId)) - Number(isOnline(a.userId)));
  const onlineCount = responders.filter((r) => isOnline(r.userId)).length;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim()) return;
    setLoading(true);
    setMessage(null);
    try {
      const text = await onAddResponder(email.trim());
      setMessage({ text, isError: false });
      setEmail("");
    } catch (err) {
      setMessage({
        text: err instanceof Error ? err.message : "Failed to add responder",
        isError: true,
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <section aria-labelledby="responders-title">
      <PanelHeader title="Responders" count={`${onlineCount} of ${responders.length} online`} />
      <h2 id="responders-title" className="sr-only">
        Responders
      </h2>

      <div className={`${PANEL} overflow-hidden`}>
        <ul className="divide-y divide-border">
          {sorted.map((r) => {
            const online = isOnline(r.userId);
            const doing = currentTask(r.userId);
            const name = r.user?.name ?? r.userId.slice(0, 8);
            return (
              <li key={r.userId} className="flex items-center gap-3 px-3.5 py-2.5">
                <Avatar name={r.user?.name} online={online} />
                <div className="min-w-0 flex-1">
                  <p
                    className={`truncate text-sm font-medium ${
                      online ? "text-foreground" : "text-muted-foreground"
                    }`}
                  >
                    {name}
                    {r.userId === currentUserId && <span className="font-normal text-muted-foreground"> (you)</span>}
                  </p>
                  {doing ? (
                    <p className="truncate text-xs text-primary">On: {doing.title}</p>
                  ) : (
                    <p className="text-xs text-muted-foreground">{online ? "Online, no task" : "Offline"}</p>
                  )}
                </div>
                {commanderId === r.userId && (
                  <span className="shrink-0 rounded-sm border border-border px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                    Commander
                  </span>
                )}
              </li>
            );
          })}
        </ul>

        <form onSubmit={handleSubmit} className="space-y-2 border-t border-border bg-elevated p-3">
          <label htmlFor="add-responder" className="sr-only">
            Add a responder by email
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id="add-responder"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Add by email"
              className="field min-w-0 flex-1"
            />
            <button type="submit" disabled={loading || !email.trim()} className="btn btn-secondary w-full gap-1 sm:w-auto">
              <Plus className="h-4 w-4" aria-hidden />
              {loading ? "Adding..." : "Add"}
            </button>
          </div>
          {message && (
            <p role="status" className={`text-xs ${message.isError ? "text-destructive" : "text-ok"}`}>
              {message.text}
            </p>
          )}
        </form>
      </div>
    </section>
  );
}
