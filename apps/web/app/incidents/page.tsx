// app/incidents/page.tsx
// Incident list — table view with search, filters and sorting
// Route: /incidents

"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createPortal } from "react-dom";
import { ChevronDown, MoreHorizontal, Plus, Search } from "lucide-react";
import { AccessibleDialog } from "@/components/ui/AccessibleDialog";
import { adminIncidentsApi, incidentsApi, Incident } from "@/lib/api";
import { StatusPill } from "@/components/incidents/StatusBadge";
import { STATUS_LABELS, STATUS_ORDER } from "@/lib/statemachine";
import { Avatar, incidentSpine, PANEL, SEVERITY, SeverityChip, shortId } from "@/components/ui/kit";
import { useAuth } from "@/hooks/useAuth";
import { useDelayedLoading } from "@/hooks/useDelayedLoading";

const SEVERITIES = ["SEV1", "SEV2", "SEV3", "SEV4"] as const;

type SortKey = "recent" | "oldest" | "severity" | "duration-longest" | "duration-shortest";
type IncidentDialogState =
  | { kind: "edit"; incident: Incident }
  | { kind: "archive" | "restore" | "delete"; incident: Incident }
  | null;

type OptionalFields = {
  service?: string;
  updatedAt?: string;
};
const withOptional = (i: Incident) => i as Incident & OptionalFields;

// "SEV1" -> "SEV-1"
function sevLabel(sev: string) {
  return SEVERITY[sev as keyof typeof SEVERITY]?.label ?? sev;
}

function nameOf(x: unknown): string {
  if (typeof x === "string") return x;
  const o = x as { name?: string; user?: { name?: string } } | null | undefined;
  return o?.name ?? o?.user?.name ?? "";
}

// "18m 42s" / "2h 05m"
function formatDuration(startIso: string, endMs: number) {
  const secs = Math.max(0, Math.floor((endMs - new Date(startIso).getTime()) / 1000));
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  if (h > 0) return `${h}h ${String(m).padStart(2, "0")}m`;
  return `${m}m ${String(s).padStart(2, "0")}s`;
}

function formatAgo(iso: string | undefined, nowMs: number) {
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

export default function IncidentsPage() {
  const router = useRouter();
  const { user } = useAuth();
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("ALL");
  const [severity, setSeverity] = useState("ALL");
  const [sort, setSort] = useState<SortKey>("recent");
  const [now, setNow] = useState(() => Date.now());
  const [dialog, setDialog] = useState<IncidentDialogState>(null);
  const [dialogError, setDialogError] = useState("");
  const [actionBusy, setActionBusy] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editSeverity, setEditSeverity] = useState<Incident["severity"]>("SEV3");
  const isAdmin = user?.role === "ADMIN";
  const showLoading = useDelayedLoading(loading);

  // Load all incidents when the page mounts
  useEffect(() => {
    async function loadIncidents() {
      try {
        const result = await incidentsApi.list();
        setIncidents(result.incidents);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load incidents");
      } finally {
        setLoading(false);
      }
    }

    loadIncidents();
  }, []);

  // Keep durations and "x ago" labels fresh
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const stamp = (i: Incident) => Date.parse(withOptional(i).updatedAt ?? i.createdAt);
    const duration = (i: Incident) => Math.max(
      0,
      (i.resolvedAt ? Date.parse(i.resolvedAt) : now) - Date.parse(i.createdAt),
    );

    const list = incidents.filter((i) => {
      if (status !== "ALL" && i.status !== status) return false;
      if (severity !== "ALL" && i.severity !== severity) return false;
      if (!q) return true;
      const service = withOptional(i).service ?? "";
      return [i.title, shortId(i.id), service].some((v) => v.toLowerCase().includes(q));
    });

    return [...list].sort((a, b) => {
      if (sort === "oldest") return stamp(a) - stamp(b);
      if (sort === "severity") {
        return a.severity.localeCompare(b.severity) || stamp(b) - stamp(a);
      }
      if (sort === "duration-longest") return duration(b) - duration(a) || stamp(b) - stamp(a);
      if (sort === "duration-shortest") return duration(a) - duration(b) || stamp(b) - stamp(a);
      return stamp(b) - stamp(a);
    });
  }, [incidents, query, status, severity, sort, now]);

  const filtersActive = query.trim() !== "" || status !== "ALL" || severity !== "ALL";

  function clearFilters() {
    setQuery("");
    setStatus("ALL");
    setSeverity("ALL");
  }

  function openIncidentDialog(nextDialog: IncidentDialogState) {
    setDialogError("");
    if (nextDialog?.kind === "edit") {
      setEditTitle(nextDialog.incident.title);
      setEditDescription(nextDialog.incident.description);
      setEditSeverity(nextDialog.incident.severity);
    }
    setDialog(nextDialog);
  }

  function closeIncidentDialog() {
    if (!actionBusy) {
      setDialog(null);
      setDialogError("");
    }
  }

  function updateIncidentInList(updatedIncident: Incident) {
    setIncidents((current) => current.map((incident) =>
      incident.id === updatedIncident.id
        ? {
            ...incident,
            ...updatedIncident,
            responders: Array.isArray(updatedIncident.responders)
              ? updatedIncident.responders
              : incident.responders ?? [],
          }
        : incident,
    ));
  }

  async function submitIncidentDialog(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!dialog) return;
    setActionBusy(true);
    setDialogError("");
    try {
      if (dialog.kind === "edit") {
        const result = await adminIncidentsApi.update(dialog.incident.id, {
          title: editTitle.trim(),
          description: editDescription.trim(),
          severity: editSeverity,
        });
        updateIncidentInList(result.incident);
      } else if (dialog.kind === "archive" || dialog.kind === "restore") {
        const result = await adminIncidentsApi.setArchived(dialog.incident.id, dialog.kind === "archive");
        updateIncidentInList(result.incident);
      } else {
        await adminIncidentsApi.delete(dialog.incident.id);
        setIncidents((current) => current.filter((incident) => incident.id !== dialog.incident.id));
      }
      setDialog(null);
    } catch (err) {
      setDialogError(err instanceof Error ? err.message : "Could not update the incident.");
    } finally {
      setActionBusy(false);
    }
  }

  if (showLoading) {
    return (
      <div role="status" className="mx-auto max-w-[1600px] space-y-5">
        <span className="sr-only">Loading incidents</span>
        <div className="flex items-end justify-between">
          <div className="space-y-2">
            <span className="skeleton h-8 w-40" />
            <span className="skeleton h-4 w-28" />
          </div>
          <span className="skeleton h-11 w-36 rounded-md" />
        </div>
        <div className={`${PANEL} divide-y divide-border`}>
          {[0, 1, 2, 3, 4].map((n) => (
            <div key={n} className="skeleton-card grid gap-3 px-4 py-4 sm:grid-cols-[minmax(10rem,1fr)_8rem_8rem]">
              <div className="space-y-2">
                <span className="skeleton h-5 w-2/3" />
                <span className="skeleton h-3 w-1/2" />
              </div>
              <span className="skeleton h-6 w-20" />
              <span className="skeleton h-6 w-24" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center py-20">
        <p className="text-sm text-destructive">{error}</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1600px]">
      {/* Page header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-foreground sm:text-[1.75rem]">Incidents</h1>
          <p className="tnum mt-1 text-sm text-muted-foreground">
            Showing {visible.length} of {incidents.length}
          </p>
        </div>
        <Link href="/incidents/new" className="btn btn-primary">
          <Plus className="h-4 w-4" aria-hidden />
          Declare incident
        </Link>
      </div>

      {/* Filters */}
      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        <label className="relative block min-w-0 flex-1 sm:max-w-[400px]">
          <span className="sr-only">Search incidents</span>
          <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search incidents…"
            className="field pl-9"
          />
        </label>

        <FilterSelect label="Filter by status" value={status} onChange={setStatus} width="sm:w-48">
          <option value="ALL">All statuses</option>
          {STATUS_ORDER.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABELS[s]}
            </option>
          ))}
        </FilterSelect>

        <FilterSelect label="Filter by severity" value={severity} onChange={setSeverity} width="sm:w-44">
          <option value="ALL">All severities</option>
          {SEVERITIES.map((s) => (
            <option key={s} value={s}>
              {sevLabel(s)}
            </option>
          ))}
        </FilterSelect>

        <FilterSelect
          label="Sort incidents"
          value={sort}
          onChange={(v) => setSort(v as SortKey)}
          width="sm:w-48"
        >
          <option value="recent">Most recent</option>
          <option value="oldest">Oldest first</option>
          <option value="severity">Highest severity</option>
          <option value="duration-longest">Longest duration</option>
          <option value="duration-shortest">Shortest duration</option>
        </FilterSelect>
      </div>

      {/* Table */}
      <div className={`${PANEL} mt-5 overflow-hidden`}>
        {visible.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <p className="text-sm text-foreground">
              {incidents.length === 0 ? "No incidents yet" : "No incidents match your filters"}
            </p>
            {filtersActive && (
              <button
                type="button"
                onClick={clearFilters}
                className="btn btn-secondary btn-sm mt-3"
              >
                Clear filters
              </button>
            )}
          </div>
        ) : (
          <>
          <div className="divide-y divide-border md:hidden">
            {visible.map((incident) => (
              <MobileIncidentCard
                key={incident.id}
                incident={incident}
                now={now}
                isAdmin={isAdmin}
                canEdit={isAdmin && incident.createdBy === user?.id}
                onOpen={() => router.push(`/incidents/${incident.id}`)}
                onEdit={() => openIncidentDialog({ kind: "edit", incident })}
                onArchive={() => openIncidentDialog({ kind: "archive", incident })}
                onRestore={() => openIncidentDialog({ kind: "restore", incident })}
                onDelete={() => openIncidentDialog({ kind: "delete", incident })}
              />
            ))}
          </div>
          <div className="hidden overflow-x-auto md:block">
            <table className={`w-full ${isAdmin ? "min-w-[700px]" : "min-w-[640px]"} text-left text-sm`}>
              <thead>
                <tr className="border-b border-border bg-elevated text-xs font-medium text-muted-foreground">
                  <th className="px-4 py-2.5 font-medium">Severity</th>
                  <th className="px-3 py-2.5 font-medium">Title</th>
                  <th className="px-3 py-2.5 font-medium">Status</th>
                  <th className="hidden px-3 py-2.5 font-medium lg:table-cell">Commander</th>
                  <th className="hidden px-3 py-2.5 font-medium md:table-cell">Responders</th>
                  <th className="px-3 py-2.5 font-medium">Open for</th>
                  <th className="hidden px-4 py-2.5 font-medium md:table-cell">Updated</th>
                  {isAdmin && <th className="w-12 px-2 py-2.5 text-right font-medium">Actions</th>}
                </tr>
              </thead>
              <tbody>
                {visible.map((incident) => (
                  <IncidentRow
                    key={incident.id}
                    incident={incident}
                    now={now}
                    isAdmin={isAdmin}
                    canEdit={isAdmin && incident.createdBy === user?.id}
                    onOpen={() => router.push(`/incidents/${incident.id}`)}
                    onEdit={() => openIncidentDialog({ kind: "edit", incident })}
                    onArchive={() => openIncidentDialog({ kind: "archive", incident })}
                    onRestore={() => openIncidentDialog({ kind: "restore", incident })}
                    onDelete={() => openIncidentDialog({ kind: "delete", incident })}
                  />
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </div>
      <AccessibleDialog
        open={dialog?.kind === "edit"}
        title="Edit incident"
        description={dialog?.kind === "edit" ? dialog.incident.title : undefined}
        onClose={closeIncidentDialog}
      >
        <form onSubmit={submitIncidentDialog} className="space-y-4">
          <label className="block space-y-1.5 text-sm font-medium">
            <span>Title</span>
            <input
              className="field w-full"
              value={editTitle}
              onChange={(event) => setEditTitle(event.target.value)}
              maxLength={200}
              required
            />
          </label>
          <label className="block space-y-1.5 text-sm font-medium">
            <span>Description</span>
            <textarea
              className="field w-full resize-y"
              value={editDescription}
              onChange={(event) => setEditDescription(event.target.value)}
              maxLength={10_000}
              rows={4}
              required
            />
          </label>
          <label className="block space-y-1.5 text-sm font-medium">
            <span>Severity</span>
            <select
              className="field w-full"
              value={editSeverity}
              onChange={(event) => setEditSeverity(event.target.value as Incident["severity"])}
            >
              {SEVERITIES.map((value) => (
                <option key={value} value={value}>{sevLabel(value)}</option>
              ))}
            </select>
          </label>
          {dialogError && <p role="alert" className="text-sm text-destructive">{dialogError}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" className="btn btn-secondary" onClick={closeIncidentDialog} disabled={actionBusy}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={actionBusy}>
              {actionBusy ? "Saving…" : "Save changes"}
            </button>
          </div>
        </form>
      </AccessibleDialog>
      <AccessibleDialog
        open={dialog?.kind === "archive" || dialog?.kind === "restore" || dialog?.kind === "delete"}
        title={
          dialog?.kind === "restore"
            ? "Restore incident"
            : dialog?.kind === "delete"
              ? "Permanently delete incident"
              : "Archive incident"
        }
        description={dialog ? dialog.incident.title : undefined}
        onClose={closeIncidentDialog}
      >
        <form onSubmit={submitIncidentDialog} className="space-y-4">
          <p className="text-sm text-muted-foreground">
            {dialog?.kind === "delete"
              ? "Deletion is allowed only when the incident has no responders, tasks, comments, decisions, or timeline history. Otherwise, archive it to preserve the record."
              : dialog?.kind === "restore"
                ? "This incident will become visible in the incident list for responders again."
                : "This incident will be archived and hidden from responder incident lists. Admins can restore it later."}
          </p>
          {dialogError && <p role="alert" className="text-sm text-destructive">{dialogError}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" className="btn btn-secondary" onClick={closeIncidentDialog} disabled={actionBusy}>Cancel</button>
            <button type="submit" className={dialog?.kind === "delete" ? "btn btn-danger" : "btn btn-primary"} disabled={actionBusy}>
              {actionBusy
                ? "Working…"
                : dialog?.kind === "delete"
                  ? "Delete permanently"
                  : dialog?.kind === "restore"
                    ? "Restore incident"
                    : "Archive incident"}
            </button>
          </div>
        </form>
      </AccessibleDialog>
    </div>
  );
}

function FilterSelect({
  label,
  value,
  onChange,
  width,
  children,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  width: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`relative w-full ${width}`}>
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-11 w-full appearance-none rounded-md border-0 bg-transparent px-3 pr-9 text-sm text-foreground shadow-none outline-none hover:bg-transparent focus-visible:ring-2 focus-visible:ring-ring"
      >
        {children}
      </select>
      <ChevronDown aria-hidden className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
    </div>
  );
}

function MobileIncidentCard({
  incident,
  now,
  isAdmin,
  canEdit,
  onOpen,
  onEdit,
  onArchive,
  onRestore,
  onDelete,
}: {
  incident: Incident;
  now: number;
  isAdmin: boolean;
  canEdit: boolean;
  onOpen: () => void;
  onEdit: () => void;
  onArchive: () => void;
  onRestore: () => void;
  onDelete: () => void;
}) {
  const extra = withOptional(incident);
  const finished = incident.status === "RESOLVED" || incident.status === "CLOSED";
  const endIso = extra.resolvedAt ?? extra.updatedAt;
  const endMs = finished && endIso ? new Date(endIso).getTime() : now;
  const responders = Array.isArray(incident.responders) ? incident.responders : [];

  return (
    <article className={`${incidentSpine(incident.severity, incident.status)} relative`}>
      <button
        type="button"
        onClick={onOpen}
        className="block w-full px-4 py-4 text-left"
      >
        <div className="flex items-center gap-2 pr-10">
          <SeverityChip severity={incident.severity} />
          <StatusPill status={incident.status} />
        </div>
        <h2 className="mt-2 text-base font-semibold leading-snug text-foreground">{incident.title}</h2>
        {extra.service && (
          <p className="mt-1 text-sm text-muted-foreground">{extra.service}</p>
        )}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
          <span className="font-mono text-xs">{shortId(incident.id)}</span>
          <span className="tnum">{formatDuration(incident.createdAt, endMs)} open</span>
        </div>
        {responders.length > 0 && (
          <div className="mt-3 flex items-center gap-2">
            <span className="flex -space-x-2">
              {responders.slice(0, 4).map((r) => (
                <span key={r.userId} title={nameOf(r)} className="rounded-md ring-2 ring-surface">
                  <Avatar name={nameOf(r)} size="sm" />
                </span>
              ))}
            </span>
            <span className="text-xs text-muted-foreground">
              {responders.length} {responders.length === 1 ? "responder" : "responders"}
            </span>
          </div>
        )}
      </button>
      {isAdmin && (
        <div className="absolute right-2 top-2">
          <IncidentActionsMenu
            incident={incident}
            canEdit={canEdit}
            onEdit={onEdit}
            onArchive={onArchive}
            onRestore={onRestore}
            onDelete={onDelete}
          />
        </div>
      )}
    </article>
  );
}

// Single incident row — the whole row opens the incident room
function IncidentRow({
  incident,
  now,
  isAdmin,
  canEdit,
  onOpen,
  onEdit,
  onArchive,
  onRestore,
  onDelete,
}: {
  incident: Incident;
  now: number;
  isAdmin: boolean;
  canEdit: boolean;
  onOpen: () => void;
  onEdit: () => void;
  onArchive: () => void;
  onRestore: () => void;
  onDelete: () => void;
}) {
  const extra = withOptional(incident);
  const finished = incident.status === "RESOLVED" || incident.status === "CLOSED";
  const endIso = extra.resolvedAt ?? extra.updatedAt;
  const endMs = finished && endIso ? new Date(endIso).getTime() : now;
  const responders = Array.isArray(incident.responders) ? incident.responders : [];
  const commander =
    responders.find((r) => r.userId === incident.commanderId)?.user?.name ?? "";

  return (
    <tr
      onClick={onOpen}
      className="cursor-pointer border-t border-border transition-colors hover:bg-accent/50"
    >
      <td className={`${incidentSpine(incident.severity, incident.status)} px-4 py-3.5 align-middle`}>
        <SeverityChip severity={incident.severity} />
      </td>

      <td className="px-3 py-3.5 align-middle">
        <Link
          href={`/incidents/${incident.id}`}
          onClick={(e) => e.stopPropagation()}
          className="font-semibold text-foreground hover:underline"
        >
          {incident.title}
        </Link>
        <p className="mt-0.5 font-mono text-xs text-muted-foreground">
          {shortId(incident.id)}
          {extra.service ? ` · ${extra.service}` : ""}
        </p>
      </td>

      <td className="px-3 py-3.5 align-middle">
        <div className="flex flex-col items-start gap-1">
          <StatusPill status={incident.status} />
          {incident.archivedAt && (
            <span className="rounded border border-border px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
              Archived
            </span>
          )}
        </div>
      </td>

      <td className="hidden px-3 py-3.5 align-middle text-muted-foreground lg:table-cell">
        {commander || "—"}
      </td>

      <td className="hidden px-3 py-3.5 align-middle md:table-cell">
        {responders.length === 0 ? (
          <span className="text-muted-foreground">—</span>
        ) : (
          <div className="flex -space-x-2">
            {responders.slice(0, 3).map((r) => (
              <span key={r.userId} title={nameOf(r)} className="rounded-md ring-2 ring-surface">
                <Avatar name={nameOf(r)} size="sm" />
              </span>
            ))}
            {responders.length > 3 && (
              <span className="flex h-6 w-6 items-center justify-center rounded-md border border-border bg-elevated text-[10px] font-semibold text-muted-foreground ring-2 ring-surface">
                +{responders.length - 3}
              </span>
            )}
          </div>
        )}
      </td>

      <td className="tnum px-3 py-3.5 align-middle text-muted-foreground">
        {formatDuration(incident.createdAt, endMs)}
      </td>

      <td className="hidden px-4 py-3.5 align-middle text-muted-foreground md:table-cell">
        {formatAgo(extra.updatedAt, now)}
      </td>
      {isAdmin && (
        <td className="px-2 py-3.5 text-right align-middle">
          <IncidentActionsMenu
            incident={incident}
            canEdit={canEdit}
            onEdit={onEdit}
            onArchive={onArchive}
            onRestore={onRestore}
            onDelete={onDelete}
          />
        </td>
      )}
    </tr>
  );
}

function IncidentActionsMenu({
  incident,
  canEdit,
  onEdit,
  onArchive,
  onRestore,
  onDelete,
}: {
  incident: Incident;
  canEdit: boolean;
  onEdit: () => void;
  onArchive: () => void;
  onRestore: () => void;
  onDelete: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const firstItemRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (open) firstItemRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const closeOnScroll = () => setOpen(false);
    window.addEventListener("scroll", closeOnScroll, true);
    return () => window.removeEventListener("scroll", closeOnScroll, true);
  }, [open]);

  function showMenu() {
    const bounds = triggerRef.current?.getBoundingClientRect();
    if (!bounds) return;
    const width = 216;
    const height = (canEdit ? 3 : 2) * 44 + 8;
    const top = window.innerHeight - bounds.bottom >= height + 8
      ? bounds.bottom + 4
      : Math.max(8, bounds.top - height - 4);
    const left = Math.max(8, Math.min(bounds.right - width, window.innerWidth - width - 8));
    setPosition({ top, left });
    setOpen(true);
  }

  function handleMenuKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const items = Array.from(
      menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)') ?? [],
    );
    const currentIndex = items.indexOf(document.activeElement as HTMLButtonElement);
    if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const direction = event.key === "ArrowDown" ? 1 : -1;
      items[(currentIndex + direction + items.length) % items.length]?.focus();
    } else if (event.key === "Home") {
      event.preventDefault();
      items[0]?.focus();
    } else if (event.key === "End") {
      event.preventDefault();
      items[items.length - 1]?.focus();
    } else if (event.key === "Tab") {
      setOpen(false);
    }
  }

  function runAction(action: () => void) {
    setOpen(false);
    action();
  }

  return (
    <div onClick={(event) => event.stopPropagation()}>
      <button
        ref={triggerRef}
        type="button"
        className="btn btn-ghost btn-icon"
        aria-label={`Actions for incident ${incident.title}`}
        aria-haspopup="menu"
        aria-controls={`incident-actions-${incident.id}`}
        aria-expanded={open}
        onClick={() => open ? setOpen(false) : showMenu()}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") {
            event.preventDefault();
            showMenu();
          }
        }}
      >
        <MoreHorizontal className="h-4 w-4" aria-hidden />
      </button>
      {open && position && createPortal(
        <>
          <button
            type="button"
            aria-hidden
            tabIndex={-1}
            className="fixed inset-0 z-[60] cursor-default"
            onClick={() => {
              setOpen(false);
              triggerRef.current?.focus();
            }}
          />
          <div
            ref={menuRef}
            id={`incident-actions-${incident.id}`}
            role="menu"
            aria-label={`Actions for incident ${incident.title}`}
            onKeyDown={handleMenuKeyDown}
            onBlur={(event) => {
              if (!menuRef.current?.contains(event.relatedTarget as Node | null)) setOpen(false);
            }}
            style={position}
            className="fixed z-[61] w-52 max-w-[calc(100vw-1rem)] rounded-xl border border-border bg-popover py-1 shadow-pop"
          >
            {canEdit && (
              <button
                ref={firstItemRef}
                type="button"
                role="menuitem"
                className="flex min-h-11 w-full items-center px-3 text-left text-sm text-foreground hover:bg-accent focus-visible:bg-accent focus-visible:outline-offset-[-2px]"
                onClick={() => runAction(onEdit)}
              >
                Edit incident
              </button>
            )}
            <button
              ref={canEdit ? undefined : firstItemRef}
              type="button"
              role="menuitem"
              className="flex min-h-11 w-full items-center px-3 text-left text-sm text-foreground hover:bg-accent focus-visible:bg-accent focus-visible:outline-offset-[-2px]"
              onClick={() => runAction(incident.archivedAt ? onRestore : onArchive)}
            >
              {incident.archivedAt ? "Restore incident" : "Archive incident"}
            </button>
            <button
              type="button"
              role="menuitem"
              className="flex min-h-11 w-full items-center px-3 text-left text-sm text-destructive hover:bg-destructive/10 focus-visible:bg-destructive/10 focus-visible:outline-offset-[-2px]"
              onClick={() => runAction(onDelete)}
            >
              Delete incident
            </button>
          </div>
        </>,
        document.body,
      )}
    </div>
  );
}
