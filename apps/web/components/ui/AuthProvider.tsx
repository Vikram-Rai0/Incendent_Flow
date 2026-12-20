// Wraps the whole app. On every page load it tries to restore the session
// from the refresh cookie, and holds the page back until it knows the answer.

"use client";

import { Suspense, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";

function waitsForSession(pathname: string) {
  return pathname.startsWith("/dashboard") ||
    pathname.startsWith("/incidents") ||
    pathname.startsWith("/admin");
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<SessionLoading />}>
      <AuthGate>{children}</AuthGate>
    </Suspense>
  );
}

function AuthGate({ children }: { children: React.ReactNode }) {
  const { refreshSession } = useAuth();
  const pathname = usePathname();

  // Public pages render immediately. Signed-in sections wait so a reload
  // does not flash the login redirect before the refresh cookie is checked.
  const [ready, setReady] = useState(() => !waitsForSession(pathname));

  useEffect(() => {
    void refreshSession().finally(() => setReady(true));
  }, [refreshSession]);

  // Without this wait, a logged-in user would flash the login redirect
  // for a moment on every reload.
  if (!ready) {
    return <SessionLoading />;
  }

  return <>{children}</>;
}

function SessionLoading() {
  return (
    <div role="status" aria-live="polite" className="flex min-h-screen items-center justify-center bg-background px-6">
      <p className="animate-enter flex items-center gap-3 rounded-xl border border-border bg-surface px-5 py-4 text-sm font-medium text-foreground shadow-soft">
        <span aria-hidden className="h-4 w-4 animate-spin rounded-full border-2 border-primary/25 border-t-primary" />
        Restoring your session...
      </p>
    </div>
  );
}