import { useSyncExternalStore } from "react";

/** Small persisted preferences (theme, followed club), shared across tabs. */
const listeners = new Set<() => void>();
function emit() {
  for (const l of listeners) l();
}
if (typeof window !== "undefined") {
  window.addEventListener("storage", emit);
}

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    /* private mode: keep it for this page only */
  }
  emit();
}

function usePref(key: string): [string | null, (v: string | null) => void] {
  const value = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => read(key),
    () => null,
  );
  return [value, (v) => write(key, v)];
}

export type ThemePref = "system" | "light" | "dark";

export function useTheme(): [ThemePref, (t: ThemePref) => void] {
  const [v, set] = usePref("pq.theme");
  const theme: ThemePref = v === "light" || v === "dark" ? v : "system";
  return [
    theme,
    (t) => {
      if (t === "system") delete document.documentElement.dataset.theme;
      else document.documentElement.dataset.theme = t;
      set(t === "system" ? null : t);
    },
  ];
}

/** The club a visitor follows in a league: a team code, "none" when they
 * chose to skip, or null when they have not been asked yet. */
export function useMyTeam(league: string): [string | null, (code: string | null) => void] {
  return usePref(`pq.team.${league}`);
}
