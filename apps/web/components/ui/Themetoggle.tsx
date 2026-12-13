// components/ui/Themetoggle.tsx
// Three-way theme control: Light, Dark, System.
// Works without a page reload and remembers the choice (see lib/theme.ts).

"use client";

import { useSyncExternalStore, type KeyboardEvent } from "react";
import { Monitor, Moon, Sun, type LucideIcon } from "lucide-react";
import {
  getPreference,
  getServerPreference,
  setPreference,
  subscribe,
  type ThemePreference,
} from "@/lib/theme";

export { THEME_KEY } from "@/lib/theme";

const OPTIONS: { value: ThemePreference; label: string; icon: LucideIcon }[] = [
  { value: "light", label: "Light", icon: Sun },
  { value: "system", label: "System", icon: Monitor },
  { value: "dark", label: "Dark", icon: Moon },
];

export function ThemeToggle({ className = "" }: { className?: string }) {
  const pref = useSyncExternalStore(subscribe, getPreference, getServerPreference);

  // Radio-group keys: arrows move the selection and the focus together
  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const dir =
      e.key === "ArrowRight" || e.key === "ArrowDown"
        ? 1
        : e.key === "ArrowLeft" || e.key === "ArrowUp"
          ? -1
          : 0;
    if (!dir) return;
    e.preventDefault();
    const i = OPTIONS.findIndex((o) => o.value === pref);
    const next = (i + dir + OPTIONS.length) % OPTIONS.length;
    setPreference(OPTIONS[next].value);
    e.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]')[next]?.focus();
  }

  return (
    <div
      role="radiogroup"
      aria-label="Color theme"
      onKeyDown={onKeyDown}
      className={`inline-flex rounded-md border border-border bg-field p-0.5 ${className}`}
    >
      {OPTIONS.map(({ value, label, icon: Icon }) => {
        const selected = pref === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={label}
            title={label}
            tabIndex={selected ? 0 : -1}
            onClick={() => setPreference(value)}
            className={`flex h-7 w-7 items-center justify-center rounded-[3px] transition-colors pointer-coarse:h-11 pointer-coarse:w-11 ${
              selected
                ? "bg-foreground text-background"
                : "text-muted-foreground hover:bg-accent hover:text-foreground"
            }`}
          >
            <Icon className="h-3.5 w-3.5 pointer-coarse:h-4 pointer-coarse:w-4" aria-hidden />
          </button>
        );
      })}
    </div>
  );
}