"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Bell, Check, Plus } from "lucide-react";
import { incidentsApi, type Incident, type TimelineEvent } from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";
import { getSocket } from "@/lib/socket";
import { ThemeToggle } from "@/components/ui/Themetoggle";
import { timeAgo } from "@/components/ui/kit";
import { useDelayedLoading } from "@/hooks/useDelayedLoading";

type Notification = {
  id: string;
  incidentId: string;
  incidentTitle: string;
  type: string;
  createdAt: string;
};

type ReadNotificationState = { userId: string; ids: string[] };

const NOTIFICATION_LABELS: Record<string, string> = {
  "incident.created": "New incident",
  "decision.created": "Decision logged",
  "comment.created": "New discussion comment",
};
const NOTIFICATION_TYPES = new Set(Object.keys(NOTIFICATION_LABELS));

function readNotificationIds(userId: string): string[] {
  try {
    const stored = window.localStorage.getItem(
      `incidentflow:read-notifications:${userId}`,
    );
    if (!stored) return [];

    const parsed: unknown = JSON.parse(stored);
    if (
      Array.isArray(parsed) &&
      parsed.every((id): id is string => typeof id === "string")
    ) {
      return parsed;
    }

    console.error("Ignoring invalid stored notification read state");
  } catch (error) {
    console.error("Failed to read notification state:", error);
  }
  return [];
}

function saveReadNotificationIds(userId: string, ids: string[]) {
  try {
    window.localStorage.setItem(
      `incidentflow:read-notifications:${userId}`,
      JSON.stringify(ids),
    );
  } catch (error) {
    console.error("Failed to save notification state:", error);
  }
}

const NEPAL_DATE_TIME = new Intl.DateTimeFormat("en-NP", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Kathmandu",
});

function formatNepalTime(iso: string) {
  return NEPAL_DATE_TIME.format(new Date(iso));
}

function notificationsFrom(
  incidents: Incident[],
  currentUserId?: string,
): Notification[] {
  return incidents
    .flatMap((incident) =>
      (incident.timelineEvents ?? [])
        .filter(
          (event: TimelineEvent) =>
            event.actorId !== currentUserId &&
            NOTIFICATION_TYPES.has(event.type),
        )
        .map((event: TimelineEvent) => ({
          id: event.id,
          incidentId: incident.id,
          incidentTitle: incident.title,
          type: event.type,
          createdAt: event.createdAt,
        })),
    )
    .sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    )
    .slice(0, 8);
}

function notificationHref(notification: Notification) {
  if (notification.type === "decision.created") {
    return `/incidents/${notification.incidentId}?focus=decision&event=${encodeURIComponent(notification.id)}`;
  }
  if (notification.type === "comment.created") {
    return `/incidents/${notification.incidentId}?focus=discussion&event=${encodeURIComponent(notification.id)}`;
  }
  return `/incidents/${notification.incidentId}?focus=incident`;
}

export function NotificationMenu() {
  const { accessToken, user } = useAuth();
  const menuRef = useRef<HTMLDivElement>(null);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [liveNotifications, setLiveNotifications] = useState<Notification[]>(
    [],
  );
  const [readState, setReadState] = useState<ReadNotificationState | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const showLoading = useDelayedLoading(loading);
  const [now, setNow] = useState(() => Date.now());
  const readStateLoaded = !!user?.id && readState?.userId === user.id;
  const readIds = readStateLoaded ? readState.ids : [];

  useEffect(() => {
    if (!user?.id) {
      setReadState(null);
      return;
    }

    setReadState({ userId: user.id, ids: readNotificationIds(user.id) });
  }, [user?.id]);

  useEffect(() => {
    let active = true;
    async function refreshNotifications() {
      try {
        const result = await incidentsApi.list();
        if (!active) return;
        setIncidents(result.incidents);
        setError(null);
      } catch (err) {
        if (active)
          setError(
            err instanceof Error ? err.message : "Failed to load notifications",
          );
      } finally {
        if (active) setLoading(false);
      }
    }

    void refreshNotifications();
    const interval = window.setInterval(
      () => void refreshNotifications(),
      60_000,
    );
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
      if (!NOTIFICATION_TYPES.has(notification.type)) return;

      setLiveNotifications((current) =>
        [
          notification,
          ...current.filter(({ id }) => id !== notification.id),
        ].slice(0, 20),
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

  useEffect(() => {
    if (!open) return;
    const closeOnOutsideClick = (event: MouseEvent) => {
      if (
        event.target instanceof Node &&
        !menuRef.current?.contains(event.target)
      )
        setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("mousedown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  const notifications = useMemo(() => {
    const combined = new Map(
      [...notificationsFrom(incidents, user?.id), ...liveNotifications].map(
        (notification) => [notification.id, notification],
      ),
    );
    return [...combined.values()]
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      )
      .slice(0, 8);
  }, [incidents, liveNotifications, user?.id]);
  const unreadCount = readStateLoaded
    ? notifications.filter((notification) => !readIds.includes(notification.id))
        .length
    : 0;

  function updateReadIds(update: (current: string[]) => string[]) {
    if (!user?.id) return;

    const current =
      readState?.userId === user.id
        ? readState.ids
        : readNotificationIds(user.id);
    const ids = update(current);
    setReadState({ userId: user.id, ids });
    saveReadNotificationIds(user.id, ids);
  }

  function markAllRead() {
    updateReadIds((current) =>
      Array.from(new Set([...current, ...notifications.map(({ id }) => id)])),
    );
  }

  function markRead(id: string) {
    updateReadIds((current) =>
      current.includes(id) ? current : [...current, id],
    );
  }

  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label={
          unreadCount ? `Notifications, ${unreadCount} unread` : "Notifications"
        }
        aria-expanded={open}
        aria-controls="notification-panel"
        className="btn btn-ghost h-10 w-10 min-h-10 relative rounded-full border-0 bg-transparent"
      >
        <Bell className="h-4 w-4" aria-hidden />
        <span className="sr-only" aria-live="polite">
          {unreadCount
            ? `${unreadCount} unread notifications`
            : "No unread notifications"}
        </span>
        {unreadCount > 0 && (
          <span
            aria-hidden
            className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold leading-none text-destructive-foreground"
          >
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <section
          id="notification-panel"
          aria-label="Notifications"
          className="fixed left-3 right-3 top-[4.25rem] z-40 max-h-[calc(100dvh-5.25rem)] overflow-hidden rounded-xl border border-border bg-popover shadow-pop sm:absolute sm:left-auto sm:right-0 sm:top-full sm:w-[22rem] sm:max-h-none"
        >
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <h2 className="text-base font-semibold text-foreground">
              Notifications
            </h2>
            <button
              type="button"
              onClick={markAllRead}
              disabled={unreadCount === 0}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-md px-2 text-sm font-medium text-muted-foreground hover:bg-accent hover:text-foreground disabled:cursor-default disabled:opacity-50"
            >
              <Check className="h-3.5 w-3.5" aria-hidden />
              Mark all read
            </button>
          </div>

          {showLoading ? (
            <div role="status" className="space-y-3 px-4 py-4">
              <span className="sr-only">Loading notifications</span>
              {[0, 1, 2].map((n) => (
                <div key={n} className="skeleton-card space-y-2 rounded-lg p-3">
                  <span className="skeleton h-4 w-3/4" />
                  <span className="skeleton h-3 w-1/2" />
                </div>
              ))}
            </div>
          ) : error ? (
            <p role="alert" className="px-4 py-5 text-sm text-destructive">
              {error}
            </p>
          ) : notifications.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-muted-foreground">
              No recent incident activity.
            </p>
          ) : (
            <ul className="max-h-[calc(100dvh-10rem)] divide-y divide-border overflow-y-auto sm:max-h-[24rem]">
              {notifications.map((notification) => {
                const unread =
                  readStateLoaded && !readIds.includes(notification.id);
                return (
                  <li key={notification.id}>
                    <Link
                      href={notificationHref(notification)}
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
                          {NOTIFICATION_LABELS[notification.type] ??
                            "Incident activity"}
                        </span>
                        <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                          {notification.incidentTitle}
                        </span>
                        <time
                          dateTime={notification.createdAt}
                          className="mt-1 block text-xs text-muted-foreground"
                        >
                          {timeAgo(notification.createdAt, now)} ·{" "}
                          {formatNepalTime(notification.createdAt)} NPT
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
      <Link
        href="/incidents/new"
        className="btn btn-primary btn-sm gap-1"
        aria-label="Declare incident"
      >
        <Plus className="h-3.5 w-3.5" aria-hidden />
        <span className="hidden min-[380px]:inline">Declare incident</span>
      </Link>
      <ThemeToggle />
    </header>
  );
}
