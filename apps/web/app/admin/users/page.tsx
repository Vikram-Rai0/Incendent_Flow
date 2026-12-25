"use client";

import { Suspense, useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { ArrowDown, ArrowUp, ChevronDown, MoreHorizontal, Search } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { createPortal } from "react-dom";
import { AccessibleDialog } from "../../../components/ui/AccessibleDialog";
import { SeverityChip } from "../../../components/ui/kit";
import { useAuth } from "../../../hooks/useAuth";
import {
  adminUsersApi,
  incidentsApi,
  type AdminUser,
  type AdminUserSort,
  type AdminUsersQuery,
  type Incident,
  type User,
} from "../../../lib/api";

type AssignedIncident = AdminUser["incidentResponders"][number]["incident"];

type DialogState =
  | { kind: "edit"; user: AdminUser }
  | { kind: "disable"; user: AdminUser }
  | { kind: "delete"; user: AdminUser }
  | { kind: "assign"; incident: Incident }
  | { kind: "removeAssignment"; incident: AssignedIncident }
  | null;

function messageFromError(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}

function UserRow({
  user,
  currentUserId,
  incidents,
  refreshUsers,
}: {
  user: AdminUser;
  currentUserId: string;
  incidents: Incident[];
  refreshUsers: () => Promise<void>;
}) {
  const isSelf = currentUserId === user.id;
  const active = !user.disabledAt;
  const [dialog, setDialog] = useState<DialogState>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuPosition, setMenuPosition] = useState<{ top: number; left: number } | null>(null);
  const [assignmentsOpen, setAssignmentsOpen] = useState(false);
  const [selectedIncidentId, setSelectedIncidentId] = useState("");
  const [incidentPickerOpen, setIncidentPickerOpen] = useState(false);
  const [incidentPickerPosition, setIncidentPickerPosition] = useState<{ top: number; left: number; width: number } | null>(null);
  const [activeIncidentIndex, setActiveIncidentIndex] = useState(0);
  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState(user.email);
  const [role, setRole] = useState<User["role"]>(user.role);
  const [adminPassword, setAdminPassword] = useState("");
  const [dialogError, setDialogError] = useState("");
  const [rowError, setRowError] = useState("");
  const [busy, setBusy] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const menuItemRef = useRef<HTMLButtonElement>(null);
  const incidentPickerButtonRef = useRef<HTMLButtonElement>(null);
  const incidentPickerListRef = useRef<HTMLDivElement>(null);

  const selectedIncident = incidents.find((incident) => incident.id === selectedIncidentId);
  const availableIncidents = incidents.filter(
    (incident) =>
      !incident.archivedAt &&
      !user.incidentResponders.some(({ incident: assigned }) => assigned.id === incident.id),
  );
  const incidentCount = user.incidentResponders.length;

  useEffect(() => {
    if (menuOpen) menuItemRef.current?.focus();
  }, [menuOpen]);

  useEffect(() => {
    if (!menuOpen) return;
    const closeOnScroll = () => setMenuOpen(false);
    window.addEventListener("scroll", closeOnScroll, true);
    return () => window.removeEventListener("scroll", closeOnScroll, true);
  }, [menuOpen]);

  useEffect(() => {
    if (!incidentPickerOpen) return;
    const updatePosition = (event: Event) => {
      if (event.target instanceof Node && incidentPickerListRef.current?.contains(event.target)) return;
      const bounds = incidentPickerButtonRef.current?.getBoundingClientRect();
      if (!bounds) return;
      const width = Math.min(Math.max(bounds.width, 280), window.innerWidth - 16);
      const height = Math.min(availableIncidents.length * 44 + 8, 256);
      const top = window.innerHeight - bounds.bottom >= height + 8
        ? bounds.bottom + 4
        : Math.max(8, bounds.top - height - 4);
      const left = Math.max(8, Math.min(bounds.left, window.innerWidth - width - 8));
      setIncidentPickerPosition({ top, left, width });
    };
    window.addEventListener("scroll", updatePosition, true);
    window.addEventListener("resize", updatePosition);
    return () => {
      window.removeEventListener("scroll", updatePosition, true);
      window.removeEventListener("resize", updatePosition);
    };
  }, [incidentPickerOpen, availableIncidents.length]);

  function showIncidentPicker(initialDirection: "first" | "last" = "first") {
    if (availableIncidents.length === 0) return;
    const bounds = incidentPickerButtonRef.current?.getBoundingClientRect();
    if (!bounds) return;
    const width = Math.min(Math.max(bounds.width, 280), window.innerWidth - 16);
    const height = Math.min(availableIncidents.length * 44 + 8, 256);
    const top = window.innerHeight - bounds.bottom >= height + 8
      ? bounds.bottom + 4
      : Math.max(8, bounds.top - height - 4);
    const left = Math.max(8, Math.min(bounds.left, window.innerWidth - width - 8));
    const selectedIndex = availableIncidents.findIndex((incident) => incident.id === selectedIncidentId);
    setActiveIncidentIndex(selectedIndex >= 0 ? selectedIndex : initialDirection === "first" ? 0 : availableIncidents.length - 1);
    setIncidentPickerPosition({ top, left, width });
    setIncidentPickerOpen(true);
  }

  function chooseIncident(incidentId: string) {
    setSelectedIncidentId(incidentId);
    setIncidentPickerOpen(false);
    incidentPickerButtonRef.current?.focus();
  }

  function handleIncidentPickerKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const direction = event.key === "ArrowDown" ? 1 : -1;
      if (!incidentPickerOpen) {
        showIncidentPicker(direction === 1 ? "first" : "last");
      } else {
        setActiveIncidentIndex((index) => (index + direction + availableIncidents.length) % availableIncidents.length);
      }
    } else if (incidentPickerOpen && event.key === "Home") {
      event.preventDefault();
      setActiveIncidentIndex(0);
    } else if (incidentPickerOpen && event.key === "End") {
      event.preventDefault();
      setActiveIncidentIndex(availableIncidents.length - 1);
    } else if (incidentPickerOpen && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault();
      const activeIncident = availableIncidents[activeIncidentIndex];
      if (activeIncident) chooseIncident(activeIncident.id);
    } else if (incidentPickerOpen && event.key === "Escape") {
      event.preventDefault();
      setIncidentPickerOpen(false);
    } else if (incidentPickerOpen && event.key === "Tab") {
      setIncidentPickerOpen(false);
    }
  }

  function showMenu() {
    const bounds = menuButtonRef.current?.getBoundingClientRect();
    if (!bounds) return;
    const menuHeight = 148;
    const menuWidth = 208;
    const top = window.innerHeight - bounds.bottom >= menuHeight + 8
      ? bounds.bottom + 4
      : Math.max(8, bounds.top - menuHeight - 4);
    const left = Math.max(8, Math.min(bounds.right - menuWidth, window.innerWidth - menuWidth - 8));
    setMenuPosition({ top, left });
    setMenuOpen(true);
  }

  function toggleMenu() {
    if (menuOpen) setMenuOpen(false);
    else showMenu();
  }

  function openDialog(nextDialog: DialogState) {
    setDialogError("");
    setRowError("");
    setAdminPassword("");
    if (nextDialog?.kind === "edit") {
      setName(nextDialog.user.name);
      setEmail(nextDialog.user.email);
      setRole(nextDialog.user.role);
    }
    setMenuOpen(false);
    setDialog(nextDialog);
  }

  function closeDialog() {
    if (busy) return;
    setDialog(null);
    setAdminPassword("");
    setDialogError("");
  }

  async function submitDialog(action: () => Promise<unknown>) {
    setBusy(true);
    setDialogError("");
    setRowError("");
    try {
      await action();
    } catch (error) {
      setDialogError(messageFromError(error));
      setBusy(false);
      return;
    }

    setDialog(null);
    setAdminPassword("");
    setSelectedIncidentId("");
    try {
      await refreshUsers();
    } catch (error) {
      setRowError(messageFromError(error));
    } finally {
      setBusy(false);
    }
  }

  async function performRowAction(action: () => Promise<unknown>) {
    setBusy(true);
    setRowError("");
    try {
      await action();
      await refreshUsers();
    } catch (error) {
      setRowError(messageFromError(error));
    } finally {
      setBusy(false);
    }
  }

  function handleMenuKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const items = Array.from(
      menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)') ?? [],
    );
    const currentIndex = items.indexOf(document.activeElement as HTMLButtonElement);
    if (event.key === "Escape") {
      event.preventDefault();
      setMenuOpen(false);
      menuButtonRef.current?.focus();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const direction = event.key === "ArrowDown" ? 1 : -1;
      const nextIndex = (currentIndex + direction + items.length) % items.length;
      items[nextIndex]?.focus();
    } else if (event.key === "Home") {
      event.preventDefault();
      items[0]?.focus();
    } else if (event.key === "End") {
      event.preventDefault();
      items[items.length - 1]?.focus();
    }
  }

  function requestAssignment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (selectedIncident) openDialog({ kind: "assign", incident: selectedIncident });
  }

  return (
    <li className="list-none rounded-md border border-border/60 shadow-soft transition-colors hover:bg-[#F3F4F6] dark:hover:bg-elevated">
      <div className="grid grid-cols-[minmax(0,1fr)_2.75rem] gap-x-2 gap-y-1 px-2 py-1 md:min-h-[54px] md:grid-cols-[minmax(12rem,1.35fr)_6rem_6rem_minmax(19rem,1.6fr)_2.75rem] md:items-center md:gap-2">
        <div className="col-start-1 row-start-1 min-w-0 md:col-auto md:row-auto">
          <p className="truncate text-sm font-medium leading-5 text-foreground">{user.name}</p>
          <p className="truncate text-xs leading-4 text-muted-foreground">{user.email}</p>
        </div>

        <div className="col-start-1 row-start-2 flex items-center gap-1 md:col-auto md:row-auto md:block">
          <span className="text-[11px] text-muted-foreground md:hidden">Role:</span>
          <span className="inline-flex rounded-md border border-border bg-elevated px-1.5 py-0.5 text-[11px] font-medium leading-4 text-foreground">
            {user.role === "ADMIN" ? "Admin" : "Responder"}
          </span>
        </div>

        <div className="col-start-2 row-start-2 flex items-center justify-end gap-1 md:col-auto md:row-auto md:block">
          <span className="text-[11px] text-muted-foreground md:hidden">Status:</span>
          <span className={`inline-flex rounded-md border px-1.5 py-0.5 text-[11px] font-medium leading-4 ${
            active ? "border-ok/30 bg-ok/10 text-ok" : "border-border bg-elevated text-muted-foreground"
          }`}>
            {active ? "Active" : "Disabled"}
          </span>
        </div>

        <div className="col-span-2 row-start-3 flex min-w-0 flex-col items-start gap-0 md:col-auto md:row-auto">
          <form onSubmit={requestAssignment} className="flex min-w-0 w-full gap-1">
            <div className="relative min-w-0 flex-1 border-b border-border/60 focus-within:border-ring">
              <button
                ref={incidentPickerButtonRef}
                id={`assign-${user.id}`}
                type="button"
                role="combobox"
                aria-label={selectedIncident
                  ? `Assign ${user.name} to ${selectedIncident.title}, ${selectedIncident.severity.replace("SEV", "SEV-")}`
                  : `Assign ${user.name} to an incident`}
                aria-haspopup="listbox"
                aria-expanded={incidentPickerOpen}
                aria-controls={`incident-options-${user.id}`}
                aria-activedescendant={incidentPickerOpen && availableIncidents[activeIncidentIndex]
                  ? `incident-option-${user.id}-${availableIncidents[activeIncidentIndex].id}`
                  : undefined}
                className="flex h-11 min-h-[2.75rem] w-full min-w-0 items-center justify-between gap-2 border-0 bg-transparent px-2 py-1 text-xs text-foreground shadow-none outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
                disabled={!active || availableIncidents.length === 0 || busy}
                onClick={() => incidentPickerOpen ? setIncidentPickerOpen(false) : showIncidentPicker()}
                onKeyDown={handleIncidentPickerKeyDown}
              >
                {selectedIncident ? (
                  <>
                    <span className="min-w-0 truncate text-left">{selectedIncident.title}</span>
                    <SeverityChip severity={selectedIncident.severity} />
                  </>
                ) : (
                  <span className="min-w-0 truncate text-left text-muted-foreground">Assign to an incident...</span>
                )}
                <ChevronDown className={`h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform ${incidentPickerOpen ? "rotate-180" : ""}`} aria-hidden />
              </button>
            </div>
            {incidentPickerOpen && incidentPickerPosition && createPortal(
              <>
                <button
                  type="button"
                  aria-hidden
                  tabIndex={-1}
                  className="fixed inset-0 z-[60] cursor-default"
                  onClick={() => {
                    setIncidentPickerOpen(false);
                    incidentPickerButtonRef.current?.focus();
                  }}
                />
                <div
                  ref={incidentPickerListRef}
                  id={`incident-options-${user.id}`}
                  role="listbox"
                  aria-label={`Available incidents for ${user.name}`}
                  className="fixed z-[61] max-h-64 overflow-y-auto rounded-lg border border-hairline bg-transparent p-1 shadow-none"
                  style={incidentPickerPosition}
                >
                  {availableIncidents.map((incident, index) => (
                    <button
                      key={incident.id}
                      id={`incident-option-${user.id}-${incident.id}`}
                      type="button"
                      role="option"
                      aria-selected={incident.id === selectedIncidentId}
                      tabIndex={-1}
                      className={`flex min-h-11 w-full items-center justify-between gap-3 rounded px-2 text-left text-sm ${
                        index === activeIncidentIndex ? "bg-accent" : "hover:bg-accent/50"
                      }`}
                      onMouseEnter={() => setActiveIncidentIndex(index)}
                      onClick={() => chooseIncident(incident.id)}
                    >
                      <span className="min-w-0 truncate text-foreground">{incident.title}</span>
                      <SeverityChip severity={incident.severity} />
                    </button>
                  ))}
                </div>
              </>,
              document.body,
            )}
            <button type="submit" className="btn btn-secondary btn-sm h-11 min-h-[2.75rem] shrink-0 px-2" disabled={!selectedIncident || busy}>
              Assign
            </button>
          </form>

        </div>

        <div className="relative col-start-2 row-start-1 justify-self-end md:col-auto md:row-auto">
          <button
            ref={menuButtonRef}
            type="button"
            className="btn btn-ghost btn-icon"
            aria-label={`Actions for ${user.name}`}
            aria-haspopup="menu"
            aria-controls={`user-actions-${user.id}`}
            aria-expanded={menuOpen}
            onClick={toggleMenu}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown") {
                event.preventDefault();
                showMenu();
              }
            }}
          >
            <MoreHorizontal className="h-4 w-4" aria-hidden />
          </button>
          {menuOpen && menuPosition && createPortal(
            <>
            <button
              type="button"
              aria-hidden
              tabIndex={-1}
              className="fixed inset-0 z-[60] cursor-default"
              onClick={() => {
                setMenuOpen(false);
                menuButtonRef.current?.focus();
              }}
            />
            <div
              ref={menuRef}
              id={`user-actions-${user.id}`}
              role="menu"
              aria-label={`Actions for ${user.name}`}
              onKeyDown={handleMenuKeyDown}
              onBlur={(event) => {
                if (!menuRef.current?.contains(event.relatedTarget as Node | null)) setMenuOpen(false);
              }}
              style={{ top: menuPosition.top, left: menuPosition.left }}
              className="fixed z-[61] w-52 max-w-[calc(100vw-1rem)] rounded-xl border border-border bg-popover py-1 shadow-pop"
            >
              <button
                ref={menuItemRef}
                type="button"
                role="menuitem"
                className="flex min-h-11 w-full items-center px-3 text-left text-sm text-foreground hover:bg-accent focus-visible:bg-accent focus-visible:outline-offset-[-2px]"
                onClick={() => openDialog({ kind: "edit", user })}
              >
                Edit
              </button>
              <button
                type="button"
                role="menuitem"
                disabled={isSelf || busy}
                className="flex min-h-11 w-full items-center px-3 text-left text-sm text-foreground hover:bg-accent focus-visible:bg-accent focus-visible:outline-offset-[-2px] disabled:cursor-not-allowed disabled:opacity-50"
                onClick={() => active
                  ? openDialog({ kind: "disable", user })
                  : void performRowAction(() => adminUsersApi.update(user.id, { active: true }))}
              >
                {active ? "Disable account" : "Enable account"}
              </button>
              <button
                type="button"
                role="menuitem"
                disabled={isSelf || busy}
                className="flex min-h-11 w-full items-center px-3 text-left text-sm text-destructive hover:bg-destructive/10 focus-visible:bg-destructive/10 focus-visible:outline-offset-[-2px] disabled:cursor-not-allowed disabled:opacity-50"
                onClick={() => openDialog({ kind: "delete", user })}
              >
                Delete account
              </button>
            </div>
            </>,
            document.body,
          )}
        </div>
      </div>

      {incidentCount > 0 && (
        <button
          type="button"
          aria-expanded={assignmentsOpen}
          aria-controls={`assignments-${user.id}`}
          onClick={() => setAssignmentsOpen((open) => !open)}
          className="mx-auto inline-flex min-h-11 w-4/5 items-center justify-center gap-1 border-t border-border/60 px-2 text-xs font-medium text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span>{assignmentsOpen ? "View less" : `View more (${incidentCount})`}</span>
          <ChevronDown className={`h-3.5 w-3.5 transition-transform ${assignmentsOpen ? "rotate-180" : ""}`} aria-hidden />
        </button>
      )}

      {assignmentsOpen && (
        <div id={`assignments-${user.id}`} className="border-t border-border bg-elevated/40 px-4 py-3 sm:pl-6">
          <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">Assigned incidents</p>
          <ul className="divide-y divide-border">
            {user.incidentResponders.map(({ incident }) => (
              <li key={incident.id} className="flex items-center justify-between gap-3 py-1">
                <Link
                  href={`/incidents/${incident.id}`}
                  className="flex min-w-0 items-center gap-2 rounded-sm text-sm text-foreground underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="truncate">{incident.title}</span>
                  <SeverityChip severity={incident.severity} />
                </Link>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm shrink-0 text-xs text-destructive hover:text-destructive"
                  aria-label={`Remove ${user.name} from ${incident.title}`}
                  disabled={busy}
                  onClick={() => openDialog({ kind: "removeAssignment", incident })}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {rowError && <p role="alert" className="mx-4 mb-3 text-sm text-destructive">{rowError}</p>}

      <AccessibleDialog
        open={dialog?.kind === "edit"}
        title={`Edit ${user.name}`}
        description="Update this user's profile and role."
        onClose={closeDialog}
      >
        {dialog?.kind === "edit" && (
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              void submitDialog(() => adminUsersApi.update(user.id, { name, email, role }));
            }}
          >
            <label className="block space-y-1.5 text-sm font-medium">
              <span>Name</span>
              <input className="input w-full" value={name} onChange={(event) => setName(event.target.value)} required maxLength={100} />
            </label>
            <label className="block space-y-1.5 text-sm font-medium">
              <span>Email</span>
              <input className="input w-full" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required maxLength={254} />
            </label>
            <label className="block space-y-1.5 text-sm font-medium">
              <span>Role</span>
              <select className="input w-full" value={role} onChange={(event) => setRole(event.target.value as User["role"])} disabled={isSelf}>
                <option value="ADMIN">Admin</option>
                <option value="RESPONDER">Responder</option>
              </select>
              {isSelf && <span className="block text-xs font-normal text-muted-foreground">You cannot change your own role.</span>}
            </label>
            {dialogError && <p role="alert" className="text-sm text-destructive">{dialogError}</p>}
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className="btn btn-secondary" onClick={closeDialog} disabled={busy}>Cancel</button>
              <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Saving..." : "Save changes"}</button>
            </div>
          </form>
        )}
      </AccessibleDialog>

      <AccessibleDialog
        open={dialog?.kind === "disable"}
        title={`Disable ${user.name}'s account?`}
        description="They will no longer be able to sign in, and existing sessions will stop working. Incident assignments are retained."
        onClose={closeDialog}
      >
        {dialog?.kind === "disable" && (
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              void submitDialog(() => adminUsersApi.update(user.id, { active: false, password: adminPassword }));
            }}
          >
            <label className="block space-y-1.5 text-sm font-medium">
              <span>Your password</span>
              <input
                className="input w-full"
                type="password"
                autoComplete="current-password"
                value={adminPassword}
                onChange={(event) => setAdminPassword(event.target.value)}
                required
              />
            </label>
            {dialogError && <p role="alert" className="text-sm text-destructive">{dialogError}</p>}
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className="btn btn-secondary" onClick={closeDialog} disabled={busy}>Cancel</button>
              <button type="submit" className="btn btn-danger" disabled={busy}>{busy ? "Disabling..." : "Disable account"}</button>
            </div>
          </form>
        )}
      </AccessibleDialog>

      <AccessibleDialog
        open={dialog?.kind === "delete"}
        title={`Delete ${user.name}'s account?`}
        description="This permanently removes the account and incident assignments. Historical incident activity is retained where possible."
        onClose={closeDialog}
      >
        {dialog?.kind === "delete" && (
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              void submitDialog(() => adminUsersApi.delete(user.id, adminPassword));
            }}
          >
            <label className="block space-y-1.5 text-sm font-medium">
              <span>Your password</span>
              <input
                className="input w-full"
                type="password"
                autoComplete="current-password"
                value={adminPassword}
                onChange={(event) => setAdminPassword(event.target.value)}
                required
              />
            </label>
            {dialogError && <p role="alert" className="text-sm text-destructive">{dialogError}</p>}
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className="btn btn-secondary" onClick={closeDialog} disabled={busy}>Cancel</button>
              <button type="submit" className="btn btn-danger" disabled={busy}>{busy ? "Deleting..." : "Delete account"}</button>
            </div>
          </form>
        )}
      </AccessibleDialog>

      <AccessibleDialog
        open={dialog?.kind === "removeAssignment"}
        title="Remove incident assignment?"
        description={dialog?.kind === "removeAssignment"
          ? `Remove ${user.name} from ${dialog.incident.title}? They will lose access to this incident.`
          : undefined}
        onClose={closeDialog}
      >
        {dialog?.kind === "removeAssignment" && (
          <div className="space-y-4">
            {dialogError && <p role="alert" className="text-sm text-destructive">{dialogError}</p>}
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className="btn btn-secondary" onClick={closeDialog} disabled={busy}>Cancel</button>
              <button
                type="button"
                className="btn btn-danger"
                disabled={busy}
                onClick={() => void submitDialog(() => adminUsersApi.removeFromIncident(user.id, dialog.incident.id))}
              >
                {busy ? "Removing..." : "Remove"}
              </button>
            </div>
          </div>
        )}
      </AccessibleDialog>

      <AccessibleDialog
        open={dialog?.kind === "assign"}
        title="Confirm incident assignment"
        description={dialog?.kind === "assign"
          ? `Assign ${user.name} to ${dialog.incident.title}? This will add them to the incident and record the assignment in its timeline.`
          : undefined}
        onClose={closeDialog}
      >
        {dialog?.kind === "assign" && (
          <div className="space-y-4">
            {dialogError && <p role="alert" className="text-sm text-destructive">{dialogError}</p>}
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className="btn btn-secondary" onClick={closeDialog} disabled={busy}>Cancel</button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy}
                onClick={() => {
                  if (dialog?.kind === "assign") {
                    void submitDialog(() => adminUsersApi.assignIncident(user.id, dialog.incident.id));
                  }
                }}
              >
                {busy ? "Assigning..." : "Assign"}
              </button>
            </div>
          </div>
        )}
      </AccessibleDialog>
    </li>
  );
}

const DEFAULT_USER_QUERY: AdminUsersQuery = {
  search: "",
  role: "all",
  status: "all",
  sort: "name",
  direction: "asc",
  page: 1,
};

function parseUserQuery(params: URLSearchParams): AdminUsersQuery {
  const rawPage = Number(params.get("page"));
  const rawRole = params.get("role");
  const rawStatus = params.get("status");
  const rawSort = params.get("sort");
  const rawDirection = params.get("direction");

  return {
    search: (params.get("search") ?? "").slice(0, 200),
    role: rawRole === "ADMIN" || rawRole === "RESPONDER" ? rawRole : "all",
    status: rawStatus === "active" || rawStatus === "disabled" ? rawStatus : "all",
    sort: rawSort === "role" || rawSort === "status" ? rawSort : "name",
    direction: rawDirection === "desc" ? "desc" : "asc",
    page: Number.isSafeInteger(rawPage) && rawPage > 0 && rawPage <= 1_000_000 ? rawPage : 1,
  };
}

function serializeUserQuery(query: AdminUsersQuery) {
  const params = new URLSearchParams();
  if (query.search) params.set("search", query.search);
  if (query.role !== "all") params.set("role", query.role);
  if (query.status !== "all") params.set("status", query.status);
  if (query.sort !== "name") params.set("sort", query.sort);
  if (query.direction !== "asc") params.set("direction", query.direction);
  if (query.page > 1) params.set("page", String(query.page));
  return params.toString();
}

function DebouncedSearch({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const [draft, setDraft] = useState(value);

  useEffect(() => {
    if (draft === value) return;
    const timer = window.setTimeout(() => {
      const normalized = draft.trim();
      setDraft(normalized);
      onChange(normalized);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [draft, onChange, value]);

  return (
    <label className="relative min-w-[13rem] flex-[1_1_13rem]">
      <span className="sr-only">Search by name or email</span>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
      <input
        type="search"
        className="field h-11 min-h-[2.75rem] pl-9 pr-3 text-sm"
        placeholder="Search name or email..."
        value={draft}
        maxLength={200}
        onChange={(event) => setDraft(event.target.value)}
      />
    </label>
  );
}

function ChevronSelect({
  label,
  value,
  className,
  onChange,
  options,
}: {
  label: string;
  value: string;
  className: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
}) {
  const id = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const selectedIndex = Math.max(0, options.findIndex((option) => option.value === value));
  const [activeIndex, setActiveIndex] = useState(selectedIndex);

  useEffect(() => {
    if (!open) return;
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (event.target instanceof Node && !containerRef.current?.contains(event.target)) {
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", closeOnOutsideClick);
    return () => document.removeEventListener("pointerdown", closeOnOutsideClick);
  }, [open]);

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const direction = event.key === "ArrowDown" ? 1 : -1;
      if (!open) {
        setActiveIndex(selectedIndex);
        setOpen(true);
      } else {
        setActiveIndex((index) => (index + direction + options.length) % options.length);
      }
    } else if (open && event.key === "Home") {
      event.preventDefault();
      setActiveIndex(0);
    } else if (open && event.key === "End") {
      event.preventDefault();
      setActiveIndex(options.length - 1);
    } else if (open && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault();
      const activeOption = options[activeIndex];
      if (activeOption) {
        onChange(activeOption.value);
        setOpen(false);
      }
    } else if (open && event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
    } else if (open && event.key === "Tab") {
      setOpen(false);
    }
  }

  return (
    <div
      ref={containerRef}
      className={`relative block ${className}`}
      onMouseEnter={() => {
        setActiveIndex(selectedIndex);
        setOpen(true);
      }}
      onMouseLeave={() => setOpen(false)}
    >
      <span id={`${id}-label`} className="sr-only">{label}</span>
      <button
        type="button"
        role="combobox"
        aria-labelledby={`${id}-label`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-options`}
        aria-activedescendant={open ? `${id}-option-${activeIndex}` : undefined}
        className="flex h-11 min-h-[2.75rem] w-full items-center justify-between gap-2 border-0 bg-transparent py-1 pl-2 pr-2 text-left text-xs text-foreground shadow-none outline-none hover:bg-transparent focus-visible:ring-2 focus-visible:ring-ring"
        onClick={() => {
          setActiveIndex(selectedIndex);
          setOpen(true);
        }}
        onKeyDown={handleKeyDown}
      >
        <span className="min-w-0 truncate">{options[selectedIndex]?.label ?? ""}</span>
        <ChevronDown className={`h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
      </button>
      {open && (
        <div
          id={`${id}-options`}
          role="listbox"
          aria-label={label}
          className="absolute left-0 top-full z-50 max-h-64 min-w-full overflow-y-auto rounded-lg border border-hairline bg-popover p-1 shadow-soft"
        >
          {options.map((option, index) => (
            <button
              key={option.value}
              id={`${id}-option-${index}`}
              type="button"
              role="option"
              aria-selected={option.value === value}
              tabIndex={-1}
              className={`flex min-h-9 w-full items-center rounded px-2 text-left text-xs text-foreground ${
                index === activeIndex ? "bg-accent" : "hover:bg-accent/50"
              }`}
              onMouseEnter={() => setActiveIndex(index)}
              onClick={() => {
                onChange(option.value);
                setOpen(false);
              }}
            >
              {option.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function visiblePageNumbers(current: number, pageCount: number): (number | "ellipsis")[] {
  if (pageCount <= 7) return Array.from({ length: pageCount }, (_, index) => index + 1);
  const pages = Array.from(new Set([1, current - 1, current, current + 1, pageCount]))
    .filter((page) => page >= 1 && page <= pageCount)
    .sort((left, right) => left - right);
  const result: (number | "ellipsis")[] = [];
  pages.forEach((page, index) => {
    if (index > 0 && page - pages[index - 1] > 1) result.push("ellipsis");
    result.push(page);
  });
  return result;
}

function AdminUsersContent() {
  const { user } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const rawSearchParams = searchParams.toString();
  const query = useMemo(() => parseUserQuery(new URLSearchParams(rawSearchParams)), [rawSearchParams]);
  const queryKey = JSON.stringify(query);
  const [pageData, setPageData] = useState<{
    queryKey: string;
    users: AdminUser[];
    total: number;
    page: number;
    pageSize: number;
  } | null>(null);
  const [tableError, setTableError] = useState<{ queryKey: string; message: string } | null>(null);
  const [retrying, setRetrying] = useState(false);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [incidentsError, setIncidentsError] = useState("");
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteError, setInviteError] = useState("");
  const [inviteSuccess, setInviteSuccess] = useState("");
  const [inviteBusy, setInviteBusy] = useState(false);
  const requestId = useRef(0);

  const updateQuery = useCallback((
    changes: Partial<AdminUsersQuery>,
    method: "push" | "replace" = "push",
  ) => {
    const nextQuery = { ...query, ...changes };
    const serialized = serializeUserQuery(nextQuery);
    const href = serialized ? `${pathname}?${serialized}` : pathname;
    if (method === "replace") router.replace(href, { scroll: false });
    else router.push(href, { scroll: false });
  }, [pathname, query, router]);

  const fetchUserPage = useCallback(async () => {
    const currentRequestId = ++requestId.current;
    const requestedQueryKey = queryKey;
    try {
      const result = await adminUsersApi.list(query);
      if (currentRequestId !== requestId.current) return;
      setPageData({ ...result, queryKey: requestedQueryKey });
      setTableError(null);
      if (result.page !== query.page) updateQuery({ page: result.page }, "replace");
    } catch (error) {
      if (currentRequestId === requestId.current) {
        setTableError({ queryKey: requestedQueryKey, message: messageFromError(error) });
      }
      throw error;
    }
  }, [query, queryKey, updateQuery]);

  useEffect(() => {
    if (!user || user.role !== "ADMIN") return;
    void fetchUserPage().catch(() => undefined);
  }, [fetchUserPage, user]);

  useEffect(() => {
    let active = true;
    incidentsApi.list()
      .then((result) => {
        if (active) setIncidents(result.incidents);
      })
      .catch((error: unknown) => {
        if (active) setIncidentsError(messageFromError(error));
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!user || user.role !== "ADMIN") router.replace("/dashboard");
  }, [router, user]);

  const changeSearch = useCallback((search: string) => {
    if (search === query.search) return;
    updateQuery({ search, page: 1 });
  }, [query.search, updateQuery]);

  const refreshUsers = useCallback(async () => {
    await fetchUserPage();
  }, [fetchUserPage]);

  if (!user || user.role !== "ADMIN") return null;

  const currentError = tableError?.queryKey === queryKey ? tableError.message : "";
  const pageDataIsCurrent = pageData?.queryKey === queryKey;
  const loading = retrying || (!pageDataIsCurrent && !currentError);
  const resultTotal = pageData?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(resultTotal / (pageData?.pageSize ?? 15)));
  const displayedPage = pageData?.page ?? query.page;
  const start = resultTotal === 0 ? 0 : (displayedPage - 1) * (pageData?.pageSize ?? 15) + 1;
  const end = Math.min(displayedPage * (pageData?.pageSize ?? 15), resultTotal);
  const hasFilters =
    query.search !== "" ||
    query.role !== "all" ||
    query.status !== "all" ||
    query.sort !== DEFAULT_USER_QUERY.sort ||
    query.direction !== DEFAULT_USER_QUERY.direction;
  const pageNumbers = visiblePageNumbers(query.page, pageCount);

  return (
    <div className="mx-auto flex h-[calc(100dvh-13.25rem)] min-h-0 w-full max-w-7xl flex-col gap-2 md:h-[calc(100dvh-13.25rem)] lg:h-[calc(100dvh-7.5rem)]">
      <header className="flex shrink-0 items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-primary">Administration</p>
          <h1 className="text-xl font-semibold leading-6 text-foreground">User management</h1>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className="hidden text-xs tabular-nums text-muted-foreground sm:inline" aria-live="polite">
            {loading ? "Updating…" : `${resultTotal} ${resultTotal === 1 ? "user" : "users"}`}
          </span>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => {
            setInviteEmail("");
            setInviteError("");
            setInviteSuccess("");
            setInviteOpen(true);
          }}>
            Invite admin
          </button>
        </div>
      </header>

      <AccessibleDialog
        open={inviteOpen}
        title="Invite an administrator"
        description="A single-use link will expire after 24 hours."
        onClose={() => !inviteBusy && setInviteOpen(false)}
      >
        <form
          className="space-y-4"
          onSubmit={async (event) => {
            event.preventDefault();
            setInviteBusy(true);
            setInviteError("");
            setInviteSuccess("");
            try {
              const result = await adminUsersApi.inviteAdmin(inviteEmail);
              setInviteSuccess(result.message);
            } catch (error) {
              setInviteError(messageFromError(error));
            } finally {
              setInviteBusy(false);
            }
          }}
        >
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-foreground">Email address</span>
            <input
              type="email"
              value={inviteEmail}
              onChange={(event) => setInviteEmail(event.target.value)}
              required
              className="h-11 w-full rounded-md border border-border bg-background px-3 text-sm"
            />
          </label>
          {inviteError && <p role="alert" className="text-sm text-destructive">{inviteError}</p>}
          {inviteSuccess && <p role="status" className="text-sm text-primary">{inviteSuccess}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" className="btn btn-secondary" disabled={inviteBusy} onClick={() => setInviteOpen(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={inviteBusy}>
              {inviteBusy ? "Sending…" : "Send invitation"}
            </button>
          </div>
        </form>
      </AccessibleDialog>

      <section aria-label="Search and filter users" className="flex shrink-0 flex-wrap items-end gap-2 rounded-lg border border-border bg-surface p-2">
        <DebouncedSearch key={query.search} value={query.search} onChange={changeSearch} />
        <ChevronSelect
          label="Filter by role"
          className="w-[calc(50%-0.25rem)] sm:w-28"
          value={query.role}
          options={[
            { value: "all", label: "All roles" },
            { value: "ADMIN", label: "Admin" },
            { value: "RESPONDER", label: "Responder" },
          ]}
          onChange={(role) => {
            if (role === "all" || role === "ADMIN" || role === "RESPONDER") {
              updateQuery({ role, page: 1 });
            }
          }}
        />
        <ChevronSelect
          label="Filter by status"
          className="w-[calc(50%-0.25rem)] sm:w-28"
          value={query.status}
          options={[
            { value: "all", label: "All status" },
            { value: "active", label: "Active" },
            { value: "disabled", label: "Disabled" },
          ]}
          onChange={(status) => {
            if (status === "all" || status === "active" || status === "disabled") {
              updateQuery({ status, page: 1 });
            }
          }}
        />
        <ChevronSelect
          label="Sort users by"
          className="min-w-[8rem] flex-1 sm:flex-none"
          value={query.sort}
          options={[
            { value: "name", label: "Name" },
            { value: "role", label: "Role" },
            { value: "status", label: "Status" },
          ]}
          onChange={(sort) => {
            if (sort === "name" || sort === "role" || sort === "status") {
              updateQuery({ sort: sort as AdminUserSort, page: 1 });
            }
          }}
        />
        <button
          type="button"
          className="btn btn-secondary btn-icon h-11 min-h-[2.75rem]"
          aria-label={`Sort ${query.direction === "asc" ? "ascending" : "descending"}`}
          title={`Sort ${query.direction === "asc" ? "ascending" : "descending"}`}
          onClick={() => updateQuery({ direction: query.direction === "asc" ? "desc" : "asc", page: 1 })}
        >
          {query.direction === "asc" ? <ArrowUp className="h-4 w-4" aria-hidden /> : <ArrowDown className="h-4 w-4" aria-hidden />}
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-sm h-11 min-h-[2.75rem] px-2 text-xs"
          disabled={!hasFilters}
          onClick={() => updateQuery(DEFAULT_USER_QUERY)}
        >
          Clear filters
        </button>
      </section>

      {incidentsError && (
        <p role="alert" className="shrink-0 text-xs text-destructive">
          Incident choices could not be loaded: {incidentsError}
        </p>
      )}

      <section className="panel flex min-h-0 flex-1 flex-col overflow-hidden p-0" aria-label="Users">
        <div
          id="user-results"
          role="region"
          aria-label="User results"
          aria-busy={loading}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
        >
          <div className="sticky top-0 z-10 hidden border-b border-border bg-elevated px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground md:grid md:grid-cols-[minmax(12rem,1.35fr)_6rem_6rem_minmax(19rem,1.6fr)_2.75rem] md:items-center md:gap-2">
            <span>User</span>
            <span>Role</span>
            <span>Status</span>
            <span>Incident assignments</span>
            <span className="sr-only">Actions</span>
          </div>

          {currentError && (
            <div role="alert" className="mx-3 mt-3 flex items-center justify-between gap-3 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              <span>{currentError}</span>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                disabled={retrying}
                onClick={() => {
                  setRetrying(true);
                  void fetchUserPage().catch(() => undefined).finally(() => setRetrying(false));
                }}
              >
                {retrying ? "Retrying…" : "Retry"}
              </button>
            </div>
          )}

          {!pageData ? (
            currentError ? null : (
              <p role="status" className="p-4 text-sm text-muted-foreground">Loading users…</p>
            )
          ) : pageData.users.length === 0 ? (
            <div className="p-4 text-sm text-muted-foreground">
              {loading ? "Updating users…" : "No users match these filters."}
            </div>
          ) : (
            <ul className="space-y-1 p-1">
              {pageData.users.map((item) => (
                <UserRow
                  key={item.id}
                  user={item}
                  currentUserId={user.id}
                  incidents={incidents}
                  refreshUsers={refreshUsers}
                />
              ))}
            </ul>
          )}
        </div>

        <footer className="flex shrink-0 flex-col gap-1.5 border-t border-border bg-surface px-2 py-1.5 sm:flex-row sm:items-center sm:justify-between sm:px-3">
          <p className="text-xs tabular-nums text-muted-foreground" aria-live="polite">
            {pageData
              ? `${loading ? "Updating · " : ""}Showing ${start}-${end} of ${resultTotal}`
              : currentError ? "Results unavailable" : "Loading results…"}
          </p>
          <nav aria-label="User pages" className="flex items-center justify-between gap-1 sm:justify-end">
            <button
              type="button"
              className="btn btn-secondary btn-sm h-10 min-h-[2.75rem] px-2 text-xs"
              disabled={loading || !!currentError || query.page <= 1}
              onClick={() => updateQuery({ page: query.page - 1 })}
            >
              Previous
            </button>
            <div className="hidden items-center gap-1 sm:flex">
              {pageNumbers.map((page, index) => page === "ellipsis" ? (
                <span key={`ellipsis-${index}`} className="px-1 text-xs text-muted-foreground" aria-hidden>…</span>
              ) : (
                <button
                  key={page}
                  type="button"
                  aria-label={`Page ${page}`}
                  aria-current={page === query.page ? "page" : undefined}
                  className={`btn btn-sm h-10 min-h-[2.75rem] min-w-10 px-2 text-xs ${
                    page === query.page ? "btn-primary" : "btn-secondary"
                  }`}
                  disabled={loading || !!currentError}
                  onClick={() => updateQuery({ page })}
                >
                  {page}
                </button>
              ))}
            </div>
            <span className="min-w-8 text-center text-xs tabular-nums text-muted-foreground sm:hidden">
              {query.page} / {pageCount}
            </span>
            <button
              type="button"
              className="btn btn-secondary btn-sm h-10 min-h-[2.75rem] px-2 text-xs"
              disabled={loading || !!currentError || query.page >= pageCount}
              onClick={() => updateQuery({ page: query.page + 1 })}
            >
              Next
            </button>
          </nav>
        </footer>
      </section>
    </div>
  );
}

export default function AdminUsersPage() {
  return (
    <Suspense fallback={<div role="status" className="h-[calc(100dvh-13rem)]" />}>
      <AdminUsersContent />
    </Suspense>
  );
}
