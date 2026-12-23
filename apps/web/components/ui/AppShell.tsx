// components/ui/AppShell.tsx
// The signed-in frame shared by /dashboard and /incidents/*.
// Redirects to login if the user is not authenticated.

"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { Sidebar, MobileNav } from "@/components/ui/Sidebar";
import { Navbar } from "@/components/ui/Navbar";

export function AppShell({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useAuth();
  const router = useRouter();

  useEffect(() => {
    // replace() keeps the protected page out of history, so Back doesn't bounce here again.
    if (!isAuthenticated) {
      router.replace("/login");
    }
  }, [isAuthenticated, router]);

  // While redirecting, show nothing
  if (!isAuthenticated) {
    return null;
  }

  return (
    <div className="min-h-dvh bg-background text-foreground lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:text-primary-foreground"
      >
        Skip to content
      </a>
      <Sidebar />
      <div className="min-w-0 lg:col-start-2">
        <Navbar />
        <MobileNav />
        {/* tabIndex lets the skip link move focus here; the outline is not needed on a non-interactive region */}
        <main
          id="main"
          tabIndex={-1}
          className="px-3.5 pt-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] outline-none sm:px-6 sm:pt-6 lg:px-10 lg:pt-8 lg:pb-8"
        >
          {children}
        </main>
      </div>
    </div>
  );
}