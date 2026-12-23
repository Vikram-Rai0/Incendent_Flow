import Link from "next/link";
import type { ReactNode } from "react";
import { incidentStatusColorClass, Logo } from "@/components/ui/kit";
import { ThemeToggle } from "@/components/ui/Themetoggle";
import { STATUS_LABELS, STATUS_ORDER } from "@/lib/statemachine";

interface AuthShellProps {
  title: string;
  subtitle: string;
  activeTab: "signin" | "signup" | "none";
  children: ReactNode;
}

export default function AuthShell({ title, subtitle, activeTab, children }: AuthShellProps) {
  const tabBase = "flex min-h-11 flex-1 items-center justify-center rounded-md text-sm font-medium transition-colors";

  return (
    <div className="grid min-h-screen bg-background text-foreground lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      {/* Brand panel: the incident lifecycle is the whole story */}
      <aside className="hidden flex-col justify-between border-r border-sidebar-border bg-sidebar p-10 text-sidebar-foreground lg:flex">
        <Link href="/" aria-label="IncidentFlow home" className="[&>span>span:last-child]:text-sidebar-foreground">
          <Logo />
        </Link>

        <div className="max-w-md">
          <h2 className="text-3xl font-semibold leading-tight">Calm coordination when production is on fire.</h2>
          <p className="mt-3 text-base leading-relaxed text-sidebar-muted">
            Live responder presence, claimed tasks and a shared timeline, so everyone knows who is doing what.
          </p>

          <ol className="mt-10 space-y-3" aria-label="Incident lifecycle">
            {STATUS_ORDER.map((s, i) => (
              <li key={s} className="flex items-center gap-4 text-sm">
                <span
                  aria-hidden
                  className={`h-1.5 rounded-[2px] status-fill-on-dark ${incidentStatusColorClass(s)}`}
                  style={{ width: `${(i + 1) * 12 + 12}px` }}
                />
                <span className="text-sidebar-foreground">{STATUS_LABELS[s]}</span>
              </li>
            ))}
          </ol>
        </div>

        <p className="text-sm text-sidebar-muted">One legal step at a time, enforced by the server.</p>
      </aside>

      {/* Sign in / register panel */}
      <main className="flex min-h-screen flex-col px-4 py-5 sm:px-10">
        <div className="flex items-center justify-between">
          <Link href="/" aria-label="IncidentFlow home" className="lg:hidden">
            <Logo />
          </Link>
          <ThemeToggle className="ml-auto" />
        </div>

        <div className="flex flex-1 items-center justify-center py-8">
          <div className="w-full max-w-sm rounded-xl border border-border bg-surface p-4 shadow-soft sm:p-8">
            <h1 className="text-[1.375rem] font-semibold leading-tight sm:text-2xl">{title}</h1>
            <p className="mt-1.5 text-sm text-muted-foreground">{subtitle}</p>

            {activeTab !== "none" && (
              <div className="mt-6 flex rounded-md border border-border bg-field p-0.5">
                <Link
                  href="/login"
                  aria-current={activeTab === "signin" ? "page" : undefined}
                  className={`${tabBase} ${activeTab === "signin" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent hover:text-foreground"}`}
                >
                  Sign in
                </Link>
                <Link
                  href="/register"
                  aria-current={activeTab === "signup" ? "page" : undefined}
                  className={`${tabBase} ${activeTab === "signup" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent hover:text-foreground"}`}
                >
                  Sign up
                </Link>
              </div>
            )}

            {children}
          </div>
        </div>
      </main>
    </div>
  );
}

export const inputClass = "field";

export const labelClass = "text-sm font-medium text-foreground";

export const primaryButtonClass = "btn btn-primary w-full";

export const errorBoxClass =
  "mt-5 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive";

export const noteBoxClass =
  "mt-5 rounded-md border border-border bg-elevated p-3 text-sm text-muted-foreground";
