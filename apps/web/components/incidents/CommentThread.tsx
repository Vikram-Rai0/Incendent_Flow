// components/incidents/CommentThread.tsx
// Discussion thread for the incident
// Comments appear in real time as others post them

"use client";

import { useState, useEffect, useRef } from "react";
import { ChevronDown, Plus } from "lucide-react";
import { Comment } from "@/lib/api";
import { Avatar, PANEL, PanelHeader } from "@/components/ui/kit";

const INITIAL_VISIBLE = 5;
const SHOW_MORE_COUNT = 5;

interface Props {
  comments: Comment[];
  currentUserId: string | undefined;
  onPostComment: (body: string) => Promise<void>;
  highlightCommentId?: string | null;
}

function formatTime(dateString: string) {
  return new Date(dateString).toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export function CommentThread({ comments, currentUserId, onPostComment, highlightCommentId }: Props) {
  const [body, setBody] = useState("");
  const [loading, setLoading] = useState(false);
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE);
  const [highlightedCommentId, setHighlightedCommentId] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const visibleComments = comments.slice(-visibleCount);
  const highlightIndex = highlightCommentId
    ? comments.findIndex((comment) => comment.id === highlightCommentId)
    : -1;

  // Auto-scroll to bottom when new comments arrive
  useEffect(() => {
    if (highlightCommentId) return;
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [comments.length, highlightCommentId]);

  useEffect(() => {
    if (!highlightCommentId || highlightIndex < 0) return;

    setVisibleCount((count) => Math.max(count, INITIAL_VISIBLE, comments.length - highlightIndex));
    setHighlightedCommentId(highlightCommentId);

    const frame = window.requestAnimationFrame(() => {
      document.getElementById(`incident-comment-${highlightCommentId}`)?.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
        block: "center",
      });
    });

    return () => window.cancelAnimationFrame(frame);
  }, [comments.length, highlightCommentId, highlightIndex]);

  useEffect(() => {
    if (!highlightedCommentId) return;

    const timeout = window.setTimeout(() => setHighlightedCommentId(null), 1000);
    return () => window.clearTimeout(timeout);
  }, [highlightedCommentId]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!body.trim()) return;
    setLoading(true);
    try {
      await onPostComment(body.trim());
      setBody("");
    } catch (err) {
      console.error("Failed to post comment:", err);
    } finally {
      setLoading(false);
    }
  }

  // Ctrl/Cmd+Enter to submit
  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      handleSubmit(e as unknown as React.FormEvent);
    }
  }

  return (
    <section id="incident-discussion" aria-labelledby="discussion-title">
      <PanelHeader title="Discussion" count={comments.length} />
      <h2 id="discussion-title" className="sr-only">
        Discussion
      </h2>

      <div className={`${PANEL} overflow-hidden`}>
        <div className="flex h-96 flex-col">
          <div
            role="log"
            aria-live="polite"
            aria-label="Discussion messages"
            className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4"
          >
            {comments.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No comments yet. Share what you are seeing.
              </p>
            ) : (
              visibleComments.map((comment) => {
                const isMe = comment.userId === currentUserId;
                const name = comment.author?.name ?? (isMe ? "You" : `${comment.userId.slice(0, 8)}…`);

                return (
                  <div
                    key={comment.id}
                    id={`incident-comment-${comment.id}`}
                    className={`flex gap-3 ${
                      highlightedCommentId === comment.id
                        ? "rounded-md bg-primary/10 ring-1 ring-inset ring-primary/40"
                        : ""
                    }`}
                  >
                    <Avatar name={name} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
                        <span className="font-semibold text-foreground">
                          {name}
                          {isMe && comment.author && (
                            <span className="font-normal text-muted-foreground"> (you)</span>
                          )}
                        </span>
                        {comment.author?.role && (
                          <span className="text-xs text-muted-foreground">{comment.author.role}</span>
                        )}
                        <time
                          dateTime={comment.createdAt}
                          className="tnum font-mono text-xs text-muted-foreground"
                        >
                          {formatTime(comment.createdAt)}
                        </time>
                      </p>
                      <p className="mt-0.5 whitespace-pre-wrap break-words text-sm text-foreground/90">
                        {comment.body}
                      </p>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={bottomRef} />
          </div>
          {comments.length > visibleCount && (
            <button
              type="button"
              onClick={() => setVisibleCount((count) => Math.min(count + SHOW_MORE_COUNT, comments.length))}
              className="flex min-h-11 w-full shrink-0 items-center justify-center gap-1 border-t border-border bg-surface text-sm font-medium text-primary hover:bg-accent"
            >
              View more ({comments.length - visibleCount} older)
              <ChevronDown className="h-4 w-4" aria-hidden />
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="border-t border-border bg-elevated p-3">
          <label htmlFor="comment-body" className="sr-only">
            Write an update
          </label>
          <textarea
            id="comment-body"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Write an update…"
            rows={3}
            className="field resize-none"
          />
          <div className="mt-2 flex items-center justify-between">
            <span className="hidden text-xs text-muted-foreground sm:inline">Ctrl + Enter to send</span>
            <button type="submit" disabled={loading || !body.trim()} className="btn btn-primary btn-sm">
              <Plus className="h-4 w-4" aria-hidden />
              {loading ? "Sending..." : "Post update"}
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
