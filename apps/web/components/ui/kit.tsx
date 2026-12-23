// components/ui/kit.tsx
// Small shared pieces used on every page: logo, severity chip, avatar,
// and a few helpers. Colors come only from the tokens in globals.css.

import type { ReactNode } from "react";
import type { Incident } from "@/lib/api";

export type Severity = Incident["severity"];

// Full class names are written out so Tailwind can see them.
export const SEVERITY: Record<
  Severity,
  { label: string; name: string; chip: string; swatch: string; spine: string; bar: string }
> = {
  SEV1: {
    label: "SEV-1",
    name: "Critical",
    chip: "text-sev1",
    swatch: "bg-sev1",
    spine: "spine spine-sev1",
    bar: "bg-sev1",
  },
  SEV2: {
    label: "SEV-2",
    name: "Major",
    chip: "text-sev2",
    swatch: "bg-sev2",
    spine: "spine spine-sev2",
    bar: "bg-sev2",
  },
  SEV3: {
    label: "SEV-3",
    name: "Minor",
    chip: "text-sev3",
    swatch: "bg-sev3",
    spine: "spine spine-sev3",
    bar: "bg-sev3",
  },
  SEV4: {
    label: "SEV-4",
    name: "Low",
    chip: "text-sev4",
    swatch: "bg-sev4",
    spine: "spine spine-sev4",
    bar: "bg-sev4",
  },
};

export const SEVERITY_ORDER: Severity[] = ["SEV1", "SEV2", "SEV3", "SEV4"];

export function severityOf(sev: string) {
  return SEVERITY[sev as Severity] ?? SEVERITY.SEV4;
}

const STATUS_SPINE: Record<Incident["status"], string> = {
  DETECTED: "spine-status-detected",
  ACKNOWLEDGED: "spine-status-acknowledged",
  INVESTIGATING: "spine-status-investigating",
  IDENTIFIED: "spine-status-identified",
  MITIGATING: "spine-status-mitigating",
  RESOLVED: "spine-status-resolved",
  CLOSED: "spine-status-closed",
};

export function incidentStatusColorClass(status: Incident["status"]) {
  return STATUS_SPINE[status];
}

export function incidentSpine(severity: string, status: Incident["status"]) {
  return `${severityOf(severity).spine} ${incidentStatusColorClass(status)} spine-combined`;
}

// Severity is always a text label plus a circular dot, never color alone.
export function SeverityChip({ severity, showName = false }: { severity: string; showName?: boolean }) {
  const s = severityOf(severity);
  return (
    <span className={`inline-flex h-[1.375rem] items-center gap-1.5 whitespace-nowrap px-1 text-xs font-semibold leading-none ${s.chip}`}>
      <span aria-hidden className={`h-2 w-2 rounded-full ${s.swatch}`} />
      {s.label}
      {showName && <span className="font-normal">{s.name}</span>}
    </span>
  );
}

// "INC-a1b2c3"
export function shortId(id: unknown) {
  return `INC-${String(id).slice(0, 6)}`;
}

export function initialsOf(name?: string | null) {
  if (!name) return "?";
  return (
    name
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase())
      .join("") || "?"
  );
}

// Square avatar with an optional presence marker.
// Presence is shape + text, not color alone: filled = online, hollow = offline.
export function Avatar({
  name,
  size = "md",
  online,
}: {
  name?: string | null;
  size?: "sm" | "md" | "lg";
  online?: boolean;
}) {
  const dims = { sm: "h-6 w-6 text-[11px]", md: "h-8 w-8 text-xs", lg: "h-9 w-9 text-[13px]" }[size];
  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center rounded-md border border-border bg-elevated font-semibold text-foreground ${dims}`}
    >
      {initialsOf(name)}
      {online !== undefined && (
        <span
          role="img"
          aria-label={online ? "Online" : "Offline"}
          title={online ? "Online" : "Offline"}
          className={`absolute -bottom-1 -right-1 h-2.5 w-2.5 rounded-full border-2 ${
            online ? "border-surface bg-ok" : "border-surface bg-muted-foreground/40"
          }`}
        />
      )}
    </span>
  );
}

// Brand mark: three rising bars, the lifecycle in miniature
export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <span className="flex h-7 w-7 items-center justify-center rounded-md bg-primary text-primary-foreground">
        <svg viewBox="0 0 16 16" className="h-4 w-4" aria-hidden fill="currentColor">
          <rect x="2" y="9" width="3" height="5" rx="0.5" />
          <rect x="6.5" y="5.5" width="3" height="8.5" rx="0.5" />
          <rect x="11" y="2" width="3" height="12" rx="0.5" />
        </svg>
      </span>
      <span className="text-[15px] font-semibold tracking-tight text-foreground">IncidentFlow</span>
    </span>
  );
}

// Heading used on every panel: title on the left, optional meta/actions on the right.
// Pass `id` when a <section aria-labelledby> points at this heading.
export function PanelHeader({
  title,
  count,
  id,
  children,
}: {
  title: string;
  count?: ReactNode;
  id?: string;
  children?: ReactNode;
}) {
  return (
    <div className="mb-2 flex items-center justify-between gap-3">
      <h2 id={id} className="title-section text-foreground">
        {title}
        {count !== undefined && (
          <span className="tnum ml-2 font-normal text-muted-foreground">{count}</span>
        )}
      </h2>
      {children && <div className="flex items-center gap-3 text-xs text-muted-foreground">{children}</div>}
    </div>
  );
}

export const PANEL = "panel";

// Borderless on purpose: it lives inside a panel.
export function EmptyState({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="px-5 py-10 text-center">
      <p className="text-sm font-medium text-foreground">{title}</p>
      {hint && <p className="meta mt-1">{hint}</p>}
    </div>
  );
}

// Loading placeholder. Decorative: put role="status" + sr-only text on the parent.
export function Skeleton({ className = "" }: { className?: string }) {
  return <span aria-hidden className={`skeleton ${className}`} />;
}

export function timeAgo(iso: string | null | undefined, nowMs: number) {
  if (!iso) return "—";
  const secs = Math.max(0, Math.floor((nowMs - new Date(iso).getTime()) / 1000));
  if (secs < 60) return "just now";
  const m = Math.floor(secs / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  return d === 1 ? "yesterday" : `${d}d ago`;
}

// "18m 42s" / "2h 05m" since a start time
export function elapsedSince(startIso: string, endMs: number) {
  const secs = Math.max(0, Math.floor((endMs - new Date(startIso).getTime()) / 1000));
  const d = Math.floor(secs / 86400);
  const h = Math.floor((secs % 86400) / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${String(m).padStart(2, "0")}m`;
  return `${m}m ${String(s).padStart(2, "0")}s`;
}