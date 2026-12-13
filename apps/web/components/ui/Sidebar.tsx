// components/ui/Sidebar.tsx
// Left rail for the signed-in app (desktop) and the compact top bar (mobile/tablet).
// Presentation only: it reads the current path and user, and calls logout.

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CircleAlert, LayoutDashboard, LogOut, Plus } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { ThemeToggle } from "@/components/ui/Themetoggle";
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

export function Sidebar() {
  const pathname = usePathname();
  const { user, logout } = useAuth();

  return (
    <aside className="sticky top-0 hidden h-screen flex-col border-r border-border bg-sidebar lg:flex">
      <div className="px-4 pb-4 pt-5">
        <Link href="/dashboard" aria-label="IncidentFlow home">
          <Logo />
        </Link>
      </div>

      <div className="px-3">
        <Link href="/incidents/new" className="btn btn-primary w-full">
          <Plus className="h-4 w-4" aria-hidden />
          Declare incident
        </Link>
      </div>

      <nav aria-label="Main" className="mt-5 flex-1 space-y-0.5 px-3">
        {NAV.map(({ href, label, icon: Icon, match }) => {
          const active = match(pathname);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`relative flex h-9 items-center gap-2.5 rounded-md px-3 text-sm font-medium transition-colors ${
                active
                  ? "bg-accent text-foreground before:absolute before:inset-y-1.5 before:left-0 before:w-0.5 before:rounded-full before:bg-primary"
                  : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden />
              {label}
            </Link>
          );
        })}
      </nav>

      <div className="space-y-3 border-t border-border p-3">
        <div className="flex items-center justify-between px-1">
          <span className="label-xs">Theme</span>
          <ThemeToggle />
        </div>
        {user && (
          <div className="flex items-center gap-2.5 rounded-md px-1 py-1">
            <Avatar name={user.name} online />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-foreground">{user.name}</p>
              <p className="truncate text-xs capitalize text-muted-foreground">{user.role.toLowerCase()}</p>
            </div>
            <button
              type="button"
              onClick={() => logout()}
              aria-label="Sign out"
              title="Sign out"
              className="btn btn-ghost btn-sm w-8 px-0"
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

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-background lg:hidden">
      <div className="flex h-14 items-center gap-2 px-4">
        <Link href="/dashboard" aria-label="IncidentFlow home" className="mr-auto">
          <Logo />
        </Link>
        <ThemeToggle />
        <Link href="/incidents/new" className="btn btn-primary btn-sm" aria-label="Declare incident">
          <Plus className="h-4 w-4" aria-hidden />
          <span className="hidden sm:inline">Declare</span>
        </Link>
        {user && (
          <button
            type="button"
            onClick={() => logout()}
            aria-label="Sign out"
            title="Sign out"
            className="btn btn-ghost btn-sm w-8 px-0"
          >
            <LogOut className="h-4 w-4" aria-hidden />
          </button>
        )}
      </div>
      <nav aria-label="Main" className="flex gap-1 px-3 pb-2">
        {NAV.map(({ href, label, match }) => {
          const active = match(pathname);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                active ? "bg-accent text-foreground" : "text-muted-foreground hover:text-foreground"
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
