// components/ui/Themetoggle.tsx
// Single light/dark mode toggle.
// Works without a page reload and remembers the choice (see lib/theme.ts).

"use client";

import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";
import {
  getResolvedTheme,
  getServerResolvedTheme,
  setPreference,
  subscribe,
} from "@/lib/theme";

export { THEME_KEY } from "@/lib/theme";

export function ThemeToggle({ className = "" }: { className?: string }) {
  const pref = useSyncExternalStore(subscribe, getResolvedTheme, getServerResolvedTheme);
  const nextTheme = pref === "dark" ? "light" : "dark";
  const Icon = pref === "dark" ? Sun : Moon;

  return (
    <button
      type="button"
      onClick={() => setPreference(nextTheme)}
      aria-label={`Switch to ${nextTheme} mode`}
      title={`Switch to ${nextTheme} mode`}
      aria-pressed={pref === "dark"}
      className={`btn btn-ghost h-10 w-10 min-h-10 rounded-full border border-border bg-field ${className}`}
    >
      <Icon className="h-4 w-4" aria-hidden />
    </button>
  );
}