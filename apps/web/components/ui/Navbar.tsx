"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Bell, Check, Plus } from "lucide-react";
import { incidentsApi, type Incident, type TimelineEvent } from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";
import { getSocket } from "@/lib/socket";
import { ThemeToggle } from "@/components/ui/Themetoggle";
import { timeAgo } from "@/components/ui/kit";
import { EVENT_LABELS } from "@/components/incidents/Timeline";

type Notification = {
  id: string;
  incidentId: string;
  incidentTitle: string;
  type: string;
  createdAt: string;
};

const NEPAL_DATE_TIME = new Intl.DateTimeFormat("en-NP", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Kathmandu",
});

function formatNepalTime(iso: string) {
  return NEPAL_DATE_TIME.format(new Date(iso));
}

function notificationsFrom(incidents: Incident[], currentUserId?: string): Notification[] {
  return incidents
    .flatMap((incident) =>
      (incident.timelineEvents ?? [])
        .filter((event: TimelineEvent) => event.actorId !== currentUserId)
        .map((event: TimelineEvent) => ({
          id: event.id,
          incidentId: incident.id,
          incidentTitle: incident.title,
          type: event.type,
          createdAt: event.createdAt,
        }))
    )
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 8);
}

export function NotificationMenu() {
  const { accessToken, user } = useAuth();
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [liveNotifications, setLiveNotifications] = useState<Notification[]>([]);
  const [readIds, setReadIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let active = true;
    async function refreshNotifications() {
      try {
        const result = await incidentsApi.list();
        if (!active) return;
        setIncidents(result.incidents);
        setError(null);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Failed to load notifications");
      } finally {
        if (active) setLoading(false);
      }
    }

    void refreshNotifications();
    const interval = window.setInterval(() => void refreshNotifications(), 60_000);
    const refreshOnFocus = () => {
      if (document.visibilityState === "visible") void refreshNotifications();
    };
    document.addEventListener("visibilitychange", refreshOnFocus);
    return () => {
      active = false;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refreshOnFocus);
    };
  }, []);

  useEffect(() => {
    if (!accessToken) return;

    const socket = getSocket(accessToken);
    const onNotification = (notification: Notification) => {
      setLiveNotifications((current) =>
        [notification, ...current.filter(({ id }) => id !== notification.id)].slice(0, 20)
      );
    };

    socket.on("notification:created", onNotification);
    if (!socket.connected) socket.connect();

    return () => {
      socket.off("notification:created", onNotification);
    };
  }, [accessToken]);

  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(interval);
  }, []);

  const notifications = useMemo(() => {
    const combined = new Map(
      [...notificationsFrom(incidents, user?.id), ...liveNotifications].map((notification) => [
        notification.id,
        notification,
      ])
    );
    return [...combined.values()]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 8);
  }, [incidents, liveNotifications, user?.id]);
  const unreadCount = notifications.filter((notification) => !readIds.includes(notification.id)).length;

  function markAllRead() {
    setReadIds((current) => Array.from(new Set([...current, ...notifications.map(({ id }) => id)])));
  }

  function markRead(id: string) {
    setReadIds((current) => (current.includes(id) ? current : [...current, id]));
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label={unreadCount ? `Notifications, ${unreadCount} unread` : "Notifications"}
        aria-expanded={open}
        aria-controls="notification-panel"
        className="btn btn-ghost btn-sm relative h-9 w-9 rounded-full p-0"
      >
        <Bell className="h-4 w-4" aria-hidden />
        <span className="sr-only" aria-live="polite">
          {unreadCount ? `${unreadCount} unread notifications` : "No unread notifications"}
        </span>
        {unreadCount > 0 && (
          <span
            aria-hidden
            className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold leading-none text-primary-foreground"
          >
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <section
          id="notification-panel"
          aria-label="Notifications"
          className="absolute right-0 top-full z-40 mt-2 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-lg border border-border bg-surface shadow-xl"
        >
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <h2 className="text-sm font-semibold text-foreground">Notifications</h2>
            <button
              type="button"
              onClick={markAllRead}
              disabled={unreadCount === 0}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground disabled:cursor-default disabled:opacity-50"
            >
              <Check className="h-3.5 w-3.5" aria-hidden />
              Mark all read
            </button>
          </div>

          {loading ? (
            <p role="status" className="px-4 py-6 text-center text-sm text-muted-foreground">Loading notifications…</p>
          ) : error ? (
            <p role="alert" className="px-4 py-5 text-sm text-muted-foreground">{error}</p>
          ) : notifications.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-muted-foreground">No recent incident activity.</p>
          ) : (
            <ul className="max-h-[min(24rem,70vh)] divide-y divide-border overflow-y-auto">
              {notifications.map((notification) => {
                const unread = !readIds.includes(notification.id);
                return (
                  <li key={notification.id}>
                    <Link
                      href={`/incidents/${notification.incidentId}`}
                      onClick={() => {
                        markRead(notification.id);
                        setOpen(false);
                      }}
                      className="flex gap-3 px-4 py-3 transition-colors hover:bg-accent/50"
                    >
                      <span
                        aria-hidden
                        className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${unread ? "bg-primary" : "bg-transparent"}`}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium text-foreground">
                          {EVENT_LABELS[notification.type] ?? notification.type}
                        </span>
                        <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                          {notification.incidentTitle}
                        </span>
                        <time dateTime={notification.createdAt} className="mt-1 block text-xs text-muted-foreground">
                          {timeAgo(notification.createdAt, now)} · {formatNepalTime(notification.createdAt)} NPT
                        </time>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

export function Navbar() {
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-end gap-2 border-b border-border bg-background px-4 sm:px-6 lg:px-8">
      <NotificationMenu />
      <Link href="/incidents/new" className="btn btn-primary btn-sm gap-1" aria-label="Declare incident">
        <Plus className="h-3.5 w-3.5" aria-hidden />
        Declare incident
      </Link>
      <ThemeToggle />
    </header>
  );
}
