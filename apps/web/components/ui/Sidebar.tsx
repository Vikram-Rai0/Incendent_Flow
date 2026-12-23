// components/ui/Sidebar.tsx
// Left rail for the signed-in app (desktop) and the compact top bar (mobile/tablet).
// Presentation only: it reads the current path and user, and calls logout.

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CircleAlert, LayoutDashboard, LogOut, Plus, Settings, Users } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { Avatar, Logo } from "@/components/ui/kit";

const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, match: (p: string) => p === "/dashboard" },
  {
    href: "/incidents",
    label: "Incidents",
    icon: CircleAlert,
    match: (p: string) => p === "/incidents" || (p.startsWith("/incidents/") && p !== "/incidents/new"),
  },
];

const ADMIN_NAV = [
  {
    href: "/admin/users",
    label: "Users",
    icon: Users,
    match: (p: string) => p === "/admin/users",
  },
  {
    href: "/admin/settings",
    label: "Settings",
    icon: Settings,
    match: (p: string) => p === "/admin/settings",
  },
];

export function Sidebar() {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const nav = user?.role === "ADMIN" ? [...NAV, ...ADMIN_NAV] : NAV;

  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden h-dvh w-[15rem] flex-col overflow-y-auto border-r border-sidebar-border bg-sidebar lg:flex">
      <div className="px-4 pb-4 pt-5">
        <Link href="/dashboard" aria-label="IncidentFlow home" className="[&>span>span:last-child]:text-sidebar-foreground">
          <Logo />
        </Link>
      </div>

      <div className="px-3">
        <Link href="/incidents/new" className="btn btn-primary w-full">
          <Plus className="h-4 w-4" aria-hidden />
          Declare incident
        </Link>
      </div>

      <nav aria-label="Main" className="mt-5 flex-1 space-y-1 px-3">
        {nav.map(({ href, label, icon: Icon, match }) => {
          const active = match(pathname);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`relative flex min-h-11 items-center gap-2.5 rounded-md px-3 text-sm font-medium transition-colors ${
                active
                  ? "sidebar-nav-active"
                  : "text-sidebar-muted hover:bg-sidebar-accent hover:text-sidebar-foreground"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden />
              {label}
            </Link>
          );
        })}
      </nav>

      <div className="space-y-3 border-t border-sidebar-border p-3">
        {user && (
          <div className="flex items-center gap-2.5 rounded-md px-1 py-1">
            <Avatar name={user.name} online />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-sidebar-foreground">{user.name}</p>
              <p className="truncate text-xs capitalize text-sidebar-muted">{user.role.toLowerCase()}</p>
            </div>
            <button
              type="button"
              onClick={() => logout()}
              aria-label="Sign out"
              title="Sign out"
              className="btn btn-ghost btn-sm btn-icon text-sidebar-muted hover:bg-sidebar-accent hover:text-sidebar-foreground"
            >
              <LogOut className="h-4 w-4" aria-hidden />
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}

// Mobile / tablet: the rail is hidden below lg, so this bar carries the same actions
export function MobileNav() {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const nav = user?.role === "ADMIN" ? [...NAV, ...ADMIN_NAV] : NAV;

  return (
    <header className="sticky top-14 z-20 border-b border-sidebar-border bg-sidebar text-sidebar-foreground lg:hidden">
      <div className="flex h-14 items-center gap-2 px-4">
        <Link href="/dashboard" aria-label="IncidentFlow home" className="mr-auto [&>span>span:last-child]:text-sidebar-foreground">
          <Logo />
        </Link>
        {user && (
          <button
            type="button"
            onClick={() => logout()}
            aria-label="Sign out"
            title="Sign out"
            className="btn btn-ghost btn-sm btn-icon text-sidebar-muted hover:bg-sidebar-accent hover:text-sidebar-foreground"
          >
            <LogOut className="h-4 w-4" aria-hidden />
          </button>
        )}
      </div>
      <nav aria-label="Main" className="mobile-nav-scroll flex gap-1 px-3 pb-2">
        {nav.map(({ href, label, match }) => {
          const active = match(pathname);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`flex min-h-11 items-center rounded-md px-3 text-sm font-medium transition-colors ${
                active ? "sidebar-nav-active" : "text-sidebar-muted hover:bg-sidebar-accent hover:text-sidebar-foreground"
              }`}
            >
              {label}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
