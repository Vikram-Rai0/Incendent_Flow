"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { ChevronDown, MoreHorizontal } from "lucide-react";
import { useRouter } from "next/navigation";
import { AccessibleDialog } from "../../../components/ui/AccessibleDialog";
import { useAuth } from "../../../hooks/useAuth";
import { adminUsersApi, incidentsApi, type AdminUser, type Incident, type User } from "../../../lib/api";

type DialogState =
  | { kind: "edit"; user: AdminUser }
  | { kind: "disable"; user: AdminUser }
  | { kind: "delete"; user: AdminUser }
  | { kind: "assign"; incident: Incident }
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
  const [assignmentsOpen, setAssignmentsOpen] = useState(false);
  const [selectedIncidentId, setSelectedIncidentId] = useState("");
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

  const selectedIncident = incidents.find((incident) => incident.id === selectedIncidentId);
  const availableIncidents = incidents.filter(
    (incident) => !user.incidentResponders.some(({ incident: assigned }) => assigned.id === incident.id),
  );
  const incidentCount = user.incidentResponders.length;

  useEffect(() => {
    if (menuOpen) menuItemRef.current?.focus();
  }, [menuOpen]);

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
    <li className="list-none">
      <div className="grid gap-3 p-4 sm:grid-cols-[minmax(12rem,1.35fr)_7rem_7rem_minmax(16rem,1.4fr)_2.75rem] sm:items-center">
        <div className="min-w-0">
          <p className="truncate font-medium text-foreground">{user.name}</p>
          <p className="truncate text-sm text-muted-foreground">{user.email}</p>
        </div>

        <div className="flex items-center justify-between gap-2 sm:block">
          <span className="text-xs text-muted-foreground sm:hidden">Role</span>
          <span className="inline-flex rounded-md border border-border bg-elevated px-2 py-1 text-xs font-medium text-foreground">
            {user.role === "ADMIN" ? "Admin" : "Responder"}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2 sm:block">
          <span className="text-xs text-muted-foreground sm:hidden">Status</span>
          <span className={`inline-flex rounded-md border px-2 py-1 text-xs font-medium ${
            active ? "border-ok/30 bg-ok/10 text-ok" : "border-border bg-elevated text-muted-foreground"
          }`}>
            {active ? "Active" : "Disabled"}
          </span>
        </div>

        <div className="min-w-0 space-y-2">
          <form onSubmit={requestAssignment} className="flex min-w-0 gap-2">
            <label className="sr-only" htmlFor={`assign-${user.id}`}>Assign {user.name} to an incident</label>
            <select
              id={`assign-${user.id}`}
              value={selectedIncidentId}
              onChange={(event) => setSelectedIncidentId(event.target.value)}
              className="input min-w-0 flex-1"
              disabled={!active || availableIncidents.length === 0 || busy}
            >
              <option value="">Assign to an incident...</option>
              {availableIncidents.map((incident) => (
                <option key={incident.id} value={incident.id}>{incident.title}</option>
              ))}
            </select>
            <button type="submit" className="btn btn-secondary btn-sm shrink-0" disabled={!selectedIncident || busy}>
              Assign
            </button>
          </form>

          {incidentCount > 0 && (
            <button
              type="button"
              aria-expanded={assignmentsOpen}
              aria-controls={`assignments-${user.id}`}
              onClick={() => setAssignmentsOpen((open) => !open)}
              className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span>{assignmentsOpen ? "View less" : `View more (${incidentCount})`}</span>
              <ChevronDown className={`h-3.5 w-3.5 transition-transform ${assignmentsOpen ? "rotate-180" : ""}`} aria-hidden />
            </button>
          )}
        </div>

        <div className="relative justify-self-end">
          <button
            ref={menuButtonRef}
            type="button"
            className="btn btn-ghost btn-icon"
            aria-label={`Actions for ${user.name}`}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown") {
                event.preventDefault();
                setMenuOpen(true);
              }
            }}
          >
            <MoreHorizontal className="h-4 w-4" aria-hidden />
          </button>
          {menuOpen && (
            <>
            <button
              type="button"
              aria-hidden
              tabIndex={-1}
              className="fixed inset-0 z-10 cursor-default"
              onClick={() => {
                setMenuOpen(false);
                menuButtonRef.current?.focus();
              }}
            />
            <div
              ref={menuRef}
              role="menu"
              aria-label={`Actions for ${user.name}`}
              onKeyDown={handleMenuKeyDown}
              onBlur={(event) => {
                if (!menuRef.current?.contains(event.relatedTarget as Node | null)) setMenuOpen(false);
              }}
              className="absolute right-0 top-full z-20 mt-1.5 w-52 rounded-xl border border-border bg-popover py-1 shadow-pop"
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
            </>
          )}
        </div>
      </div>

      {assignmentsOpen && (
        <div id={`assignments-${user.id}`} className="border-t border-border bg-elevated/40 px-4 py-3 sm:pl-6">
          <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">Assigned incidents</p>
          <ul className="flex flex-wrap gap-2">
            {user.incidentResponders.map(({ incident }) => (
              <li key={incident.id}>
                <span className="inline-flex rounded-md border border-border bg-panel px-2 py-1 text-xs text-foreground">
                  {incident.title}
                </span>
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

export default function AdminUsersPage() {
  const { user } = useAuth();
  const router = useRouter();
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [loadingData, setLoadingData] = useState(true);

  const loadData = useCallback(async () => {
    setError("");
    try {
      const [usersResult, incidentsResult] = await Promise.all([adminUsersApi.list(), incidentsApi.list()]);
      setUsers(usersResult.users);
      setIncidents(incidentsResult.incidents);
    } catch (loadError) {
      setError(messageFromError(loadError));
      throw loadError;
    }
  }, []);

  useEffect(() => {
    if (!user || user.role !== "ADMIN") {
      router.replace("/dashboard");
      return;
    }

    let active = true;
    loadData()
      .catch(() => undefined)
      .finally(() => {
        if (active) setLoadingData(false);
      });
    return () => {
      active = false;
    };
  }, [loadData, router, user]);

  const filteredUsers = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return users;
    return users.filter((item) =>
      item.name.toLowerCase().includes(query) ||
      item.email.toLowerCase().includes(query) ||
      item.role.toLowerCase().includes(query),
    );
  }, [search, users]);

  if (!user || user.role !== "ADMIN") return null;

  return (
    <main className="mx-auto w-full max-w-7xl space-y-6 p-4 sm:p-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-primary">Administration</p>
          <h1 className="mt-1 text-2xl font-semibold text-foreground">User management</h1>
          <p className="mt-1 text-sm text-muted-foreground">Manage accounts, roles, and incident assignments.</p>
        </div>
        <label className="w-full sm:max-w-xs">
          <span className="sr-only">Search users</span>
          <input
            type="search"
            className="input w-full"
            placeholder="Search name, email, or role..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
      </header>

      {error && (
        <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
          <button type="button" onClick={() => void loadData().catch(() => undefined)} className="ml-2 font-semibold underline underline-offset-2">
            Try again
          </button>
        </div>
      )}

      <section className="panel overflow-visible p-0" aria-label="Users">
        <div className="hidden border-b border-border bg-elevated/40 px-4 py-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground sm:grid sm:grid-cols-[minmax(12rem,1.35fr)_7rem_7rem_minmax(16rem,1.4fr)_2.75rem]">
          <span>User</span>
          <span>Role</span>
          <span>Status</span>
          <span>Incident assignments</span>
          <span className="sr-only">Actions</span>
        </div>
        {loadingData ? (
          <p className="p-6 text-sm text-muted-foreground">Loading users...</p>
        ) : filteredUsers.length === 0 ? (
          <p className="p-6 text-sm text-muted-foreground">{users.length ? "No users match your search." : "No users found."}</p>
        ) : (
          <ul className="divide-y divide-border">
            {filteredUsers.map((item) => (
              <UserRow
                key={item.id}
                user={item}
                currentUserId={user.id}
                incidents={incidents}
                refreshUsers={loadData}
              />
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
