// lib/theme.ts
// Theme preference logic: "light" | "dark" | "system".
// The choice is saved in localStorage and applied by toggling the "dark"
// class on <html>. app/layout.tsx runs the same logic in an inline script
// before first paint, so the page never flashes the wrong theme.

export type ThemePreference = "light" | "dark" | "system";

export const THEME_KEY = "theme";

const listeners = new Set<() => void>();
let current: ThemePreference | null = null;

function systemPrefersDark() {
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function readStored(): ThemePreference {
  try {
    const v = localStorage.getItem(THEME_KEY);
    if (v === "light" || v === "dark" || v === "system") return v;
  } catch {
    // storage can be blocked (private mode); fall through to system
  }
  return "system";
}

// Puts the class and color-scheme on <html> for the given preference
export function applyTheme(pref: ThemePreference) {
  const dark = pref === "dark" || (pref === "system" && systemPrefersDark());
  const root = document.documentElement;
  root.classList.toggle("dark", dark);
  root.style.colorScheme = dark ? "dark" : "light";
}

export function getPreference(): ThemePreference {
  if (current === null) current = readStored();
  return current;
}

export function getResolvedTheme(): "light" | "dark" {
  const preference = getPreference();
  return preference === "system" ? (systemPrefersDark() ? "dark" : "light") : preference;
}

export const getServerResolvedTheme = (): "light" => "light";

export function setPreference(pref: ThemePreference) {
  current = pref;
  try {
    localStorage.setItem(THEME_KEY, pref);
  } catch {
    // the choice still applies for this visit
  }
  applyTheme(pref);
  listeners.forEach((l) => l());
}

// For useSyncExternalStore. Also re-applies the theme when the operating
// system preference changes (only matters while "system" is selected) and
// when another tab changes the saved choice.
export function subscribe(onChange: () => void) {
  listeners.add(onChange);

  const media = window.matchMedia("(prefers-color-scheme: dark)");
  const onSystem = () => {
    if (getPreference() === "system") {
      applyTheme("system");
      onChange();
    }
  };
  const onStorage = (e: StorageEvent) => {
    if (e.key !== THEME_KEY) return;
    current = readStored();
    applyTheme(current);
    onChange();
  };

  media.addEventListener("change", onSystem);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(onChange);
    media.removeEventListener("change", onSystem);
    window.removeEventListener("storage", onStorage);
  };
}

export const getServerPreference = (): ThemePreference => "system";
