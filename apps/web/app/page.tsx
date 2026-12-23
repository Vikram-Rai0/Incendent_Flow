import type { Metadata } from "next";
import Link from "next/link";
import { LogIn, Plus } from "lucide-react";
import {
  CAPABILITIES,
  ENGINEERING,
  FACTS,
  FEATURES,
  NAV_LINKS,
  STEPS,
} from "@/components/landing/content";
import { STATUS_LABELS, STATUS_ORDER } from "@/lib/statemachine";
import { incidentStatusColorClass, Logo, PANEL, SeverityChip } from "@/components/ui/kit";
import { ThemeToggle } from "@/components/ui/Themetoggle";

export const metadata: Metadata = {
  title: "IncidentFlow — coordinated incident response",
  description:
    "Coordinate responders, tasks, decisions, and incident updates in one shared workspace—from the first alert through resolution.",
  openGraph: {
    title: "IncidentFlow",
    description: "One workspace for a clear, coordinated incident response.",
  },
};

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:text-primary-foreground"
      >
        Skip to content
      </a>
      <Header />
      <main id="main">
        <Hero />
        <Room />
        <Shift />
        <Server />
        <Close />
      </main>
      <Footer />
    </div>
  );
}

function Header() {
  return (
    <header className="sticky top-0 z-40 border-b border-hairline bg-background">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-3 sm:gap-6 sm:px-6">
        <Link href="/" aria-label="IncidentFlow home" className="shrink-0">
          <Logo />
        </Link>
        <nav aria-label="On this page" className="hidden items-center gap-5 md:flex">
          {NAV_LINKS.map((link) => (
            <a key={link.href} href={link.href} className="flex min-h-11 items-center rounded-md px-2 text-sm text-muted-foreground hover:bg-accent hover:text-foreground">
              {link.label}
            </a>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-1 sm:gap-1.5">
          <ThemeToggle />
          <Link href="/login" aria-label="Sign in" className="btn btn-ghost btn-icon hidden min-[360px]:inline-flex sm:w-auto sm:px-3">
            <LogIn className="h-4 w-4 sm:hidden" aria-hidden />
            <span className="hidden sm:inline">Sign in</span>
          </Link>
          <Link href="/register" aria-label="Create workspace" className="btn btn-primary btn-icon sm:w-auto sm:px-3">
            <Plus className="h-4 w-4 sm:hidden" aria-hidden />
            <span className="hidden sm:inline">Create workspace</span>
          </Link>
        </div>
      </div>
      <nav aria-label="On this page" className="grid grid-cols-3 border-t border-hairline px-1 py-1 sm:px-3 md:hidden">
        {NAV_LINKS.map((link) => (
          <a
            key={link.href}
            href={link.href}
            className="flex min-h-11 items-center justify-center px-2 text-center text-[13px] leading-tight text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            {link.label}
          </a>
        ))}
      </nav>
    </header>
  );
}

function Hero() {
  return (
    <section className="landing-hero">
      <div className="mx-auto grid max-w-6xl gap-12 px-4 py-14 sm:px-6 sm:py-20 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)] lg:items-end lg:gap-16 lg:py-24">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-primary">Incident response coordination</p>
          <h1 className="mt-4 max-w-[14ch] text-[2.6rem] font-semibold leading-[0.96] tracking-[-0.035em] sm:text-6xl">
            Respond together. Keep every detail in context.
          </h1>
          <p className="mt-6 max-w-md text-base leading-relaxed text-muted-foreground sm:text-lg">
            Coordinate responders, tasks, decisions, and updates in one incident workspace. Everyone can follow the
            current status and shared record from first response through resolution.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link href="/register" className="btn btn-primary min-h-11 px-5">
              Create a workspace
            </Link>
            <Link href="/login" className="btn btn-secondary min-h-11 px-5">
              Sign in
            </Link>
          </div>
        </div>
        <RoomBoard />
      </div>
    </section>
  );
}

function RoomBoard() {
  return (
    <figure className="m-0">
      <div aria-hidden className={`${PANEL} panel-interactive spine spine-sev2 overflow-hidden`}>
        <div className="flex items-center gap-3 border-b border-border bg-elevated/80 px-4 py-2.5">
          <span className="font-mono text-[11px] text-muted-foreground">INC-4f2a9c</span>
          <SeverityChip severity="SEV2" showName />
          <span className="ml-auto inline-flex items-center gap-1.5 font-mono text-[11px] text-ok">
            <span className="h-1.5 w-1.5 rounded-full bg-ok" />
            ACTIVE
          </span>
        </div>

        <div className="px-4 pb-4 pt-3.5">
          <p className="text-[15px] font-semibold tracking-tight">Checkout latency after the 14:10 deploy</p>
          <p className="mt-1 text-xs text-muted-foreground">Opened by Alex · responders Alex, Sam</p>

          <div className="mt-4">
            <div className="flex gap-1" aria-hidden>
              {STATUS_ORDER.map((status) => (
                <span
                  key={status}
                  className={`h-1.5 flex-1 rounded-[2px] ${
                    STATUS_ORDER.indexOf(status) <= STATUS_ORDER.indexOf("INVESTIGATING")
                      ? `status-fill ${incidentStatusColorClass(status)}`
                      : "bg-border"
                  }`}
                />
              ))}
            </div>
            <p className="mt-2 text-xs">
              <span className="font-medium">Investigating</span>
              <span className="text-muted-foreground"> · {STATUS_LABELS.DETECTED} to {STATUS_LABELS.CLOSED}</span>
            </p>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-[1.2fr_0.8fr]">
            <ul className="divide-y divide-border rounded-md border border-border">
              <li className="px-3 py-2.5">
                <p className="text-sm font-medium">Check the connection pool</p>
                <p className="mt-0.5 font-mono text-[11px] text-primary">Alex · claimed</p>
              </li>
              <li className="px-3 py-2.5">
                <p className="text-sm font-medium">Compare the 14:10 deploy</p>
                <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">Unclaimed</p>
              </li>
              <li className="bg-accent px-3 py-2.5">
                  <p className="text-sm font-medium text-foreground">Sam asked for the pool task</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">Already claimed by Alex. The room was updated.</p>
              </li>
            </ul>

            <ol className="space-y-2.5 border-border sm:border-l sm:pl-3">
              <Log time="14:12" text="Alex opened the incident" />
              <Log time="14:14" text="Status moved to Investigating" />
              <Log time="14:16" text="Alex claimed the pool task" />
              <Log time="14:18" text="Decision: hold the next deploy" />
            </ol>
          </div>
        </div>
      </div>
      <figcaption className="mt-2.5 font-mono text-[11px] text-muted-foreground">Illustrative incident workspace</figcaption>
    </figure>
  );
}

function Log({ time, text }: { time: string; text: string }) {
  return (
    <li className="grid grid-cols-[3.2rem_1fr] gap-2 text-xs">
      <span className="font-mono text-muted-foreground">{time}</span>
      <span>{text}</span>
    </li>
  );
}

function Room() {
  return (
    <section id="room" aria-labelledby="room-title" className="scroll-mt-16 bg-surface">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-6 sm:py-20 lg:grid-cols-[16rem_1fr] lg:gap-16">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">The workspace</p>
          <h2 id="room-title" className="mt-3 text-3xl font-semibold tracking-[-0.03em] sm:text-4xl">
            Everything the response team needs, together
          </h2>
        </div>
        <dl>
          {FEATURES.map(({ index, title, text, icon: Icon }) => (
            <div key={title} className="grid gap-x-6 border-t border-border py-4 sm:grid-cols-[5.5rem_16rem_1fr] sm:items-baseline">
              <div className="flex items-center gap-2 font-mono text-xs text-muted-foreground">
                <Icon className="h-4 w-4 text-primary" aria-hidden />
                {index}
              </div>
              <dt className="mt-2 font-medium sm:mt-0">{title}</dt>
              <dd className="mt-1 text-sm leading-relaxed text-muted-foreground sm:mt-0">{text}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

function Shift() {
  return (
    <section id="shift" aria-labelledby="shift-title" className="scroll-mt-16 bg-elevated">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-6 sm:py-20 lg:grid-cols-[1fr_1.15fr] lg:items-start">
        <div className="lg:sticky lg:top-24">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">The response flow</p>
          <h2 id="shift-title" className="mt-3 max-w-[12ch] text-3xl font-semibold tracking-[-0.03em] sm:text-4xl">
            A clear path from first alert to resolution
          </h2>
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-muted-foreground">
            Bring the right people together, make ownership visible, and keep decisions and updates connected to the incident.
          </p>
          <dl className="mt-8 max-w-sm divide-y divide-border border-y border-border">
            {FACTS.map((fact) => (
              <div key={fact.k} className="grid grid-cols-[6.5rem_1fr] gap-3 py-3">
                <dt className="font-mono text-[11px] uppercase tracking-wide text-muted-foreground">{fact.k}</dt>
                <dd className="text-sm">{fact.v}</dd>
              </div>
            ))}
          </dl>
        </div>
        <ol className="border-l border-border">
          {STEPS.map((step) => (
            <li key={step.title} className="relative pb-10 pl-6 last:pb-0">
              <span aria-hidden className="absolute -left-[5px] top-1.5 h-2 w-2 rounded-full bg-primary" />
              <p className="font-mono text-[11px] text-muted-foreground">{step.time}</p>
              <h3 className="mt-1 text-xl font-semibold tracking-tight">{step.title}</h3>
              <p className="mt-1.5 max-w-md text-sm leading-relaxed text-muted-foreground">{step.text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function Server() {
  return (
    <section id="server" aria-labelledby="server-title" className="scroll-mt-16 bg-sidebar text-sidebar-foreground">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
        <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-sidebar-muted">Operational controls</p>
            <h2 id="server-title" className="mt-3 max-w-xl text-3xl font-semibold tracking-[-0.03em] sm:text-4xl">
              Consistent response, with the right access
            </h2>
          </div>
          <Link href="/register" className="btn btn-secondary min-h-11 px-5">
            Create a workspace
          </Link>
        </div>

        <dl className="mt-10 grid gap-3 sm:grid-cols-2">
          {ENGINEERING.map((item) => (
            <div key={item.title} className="rounded-xl border border-sidebar-border bg-sidebar-accent px-5 py-5 shadow-soft">
              <dt className="font-medium">{item.title}</dt>
              <dd className="mt-1.5 text-sm leading-relaxed text-sidebar-muted">{item.text}</dd>
            </div>
          ))}
        </dl>

        <p className="mt-6 font-mono text-xs leading-relaxed text-sidebar-muted">{CAPABILITIES.join("  ·  ")}</p>
      </div>
    </section>
  );
}

function Close() {
  return (
    <section aria-labelledby="close-title" className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-16 sm:flex-row sm:items-end sm:justify-between sm:px-6 sm:py-20">
      <div>
        <h2 id="close-title" className="max-w-lg text-3xl font-semibold tracking-[-0.03em] sm:text-4xl">
          Keep your next response coordinated.
        </h2>
        <p className="mt-3 max-w-md text-sm text-muted-foreground">
          Bring your responders, tasks, decisions, and incident history into one shared workspace.
        </p>
      </div>
      <div className="flex shrink-0 gap-3">
        <Link href="/register" className="btn btn-primary min-h-11 px-5">
          Create a workspace
        </Link>
        <Link href="/login" className="btn btn-secondary min-h-11 px-5">
          Sign in
        </Link>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="border-t border-hairline bg-surface">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-6 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p>IncidentFlow · Incident response coordination</p>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-5 gap-y-2">
          {NAV_LINKS.map((link) => (
            <a key={link.href} href={link.href} className="inline-flex min-h-11 items-center hover:text-foreground">
              {link.label}
            </a>
          ))}
          <Link href="/login" className="inline-flex min-h-11 items-center hover:text-foreground">Sign in</Link>
          <Link href="/register" className="inline-flex min-h-11 items-center hover:text-foreground">Create workspace</Link>
        </nav>
      </div>
    </footer>
  );
}
