import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, ScrollRestoration, useLocation } from "react-router";
import { useTheme, type ThemePref } from "../lib/prefs";

const NAV = [
  { to: "/", label: "Champions League", end: true },
  { to: "/matchday", label: "Matchday" },
  { to: "/replay", label: "Replays" },
  { to: "/premier-league", label: "Premier League" },
  { to: "/how-it-works", label: "How it works" },
];

export function Wordmark() {
  return (
    <Link to="/" className="group inline-flex items-center gap-2" aria-label="Pitchquake home">
      <svg viewBox="0 0 32 32" className="h-7 w-7" aria-hidden>
        <circle cx="16" cy="16" r="9" fill="none" stroke="var(--brand-ink)" strokeWidth="2" />
        <path
          d="M3 16h7l2.5-6 3 12 3-9 2 3H29"
          fill="none"
          stroke="var(--tier-1)"
          strokeWidth="2.4"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      </svg>
      <span className="display text-[24px] tracking-tight text-brand-ink">Pitchquake</span>
    </Link>
  );
}

const THEME_NEXT: Record<ThemePref, ThemePref> = { system: "light", light: "dark", dark: "system" };
const THEME_LABEL: Record<ThemePref, string> = {
  system: "Theme follows your device",
  light: "Light theme",
  dark: "Dark theme",
};

/** Cycles device, light, dark. Drawn icons: a half disc, a sun, a moon. */
export function ThemeButton({ className = "" }: { className?: string }) {
  const [theme, setTheme] = useTheme();
  return (
    <button
      type="button"
      onClick={() => setTheme(THEME_NEXT[theme])}
      className={`inline-flex h-9 w-9 items-center justify-center rounded-full text-brand-ink hover:bg-white/10 ${className}`}
      aria-label={`${THEME_LABEL[theme]}. Switch to ${THEME_LABEL[THEME_NEXT[theme]].toLowerCase()}`}
      title={THEME_LABEL[theme]}
    >
      <svg viewBox="0 0 20 20" width="19" height="19" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.6">
        {theme === "system" && (
          <>
            <circle cx="10" cy="10" r="6.5" />
            <path d="M10 3.5a6.5 6.5 0 0 1 0 13Z" fill="currentColor" />
          </>
        )}
        {theme === "light" && (
          <>
            <circle cx="10" cy="10" r="3.6" />
            {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
              <line
                key={a}
                x1="10"
                y1="1.8"
                x2="10"
                y2="3.8"
                strokeLinecap="round"
                transform={`rotate(${a} 10 10)`}
              />
            ))}
          </>
        )}
        {theme === "dark" && <path d="M15.5 12.6A6.5 6.5 0 0 1 7.4 4.5a6.5 6.5 0 1 0 8.1 8.1Z" strokeLinejoin="round" />}
      </svg>
    </button>
  );
}

export function Shell() {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [shownFor, setShownFor] = useState(pathname);
  if (shownFor !== pathname) {
    setShownFor(pathname);
    setOpen(false);
  }
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-2 focus:z-50 focus:rounded focus:bg-surface focus:px-3 focus:py-2"
      >
        Skip to content
      </a>
      <header className="sticky top-0 z-40 bg-brand text-brand-ink shadow-[0_1px_0_rgb(0_0_0/0.15)]">
        <div className="mx-auto flex h-14 max-w-7xl items-center gap-4 px-4 md:px-6">
          <Wordmark />
          <nav aria-label="Main" className="ml-auto hidden lg:block">
            <ul className="flex items-center gap-0.5 text-[15px]">
              {NAV.map((n) => (
                <li key={n.to}>
                  <NavLink
                    to={n.to}
                    end={n.end}
                    className={({ isActive }) =>
                      `relative block rounded-md px-3 py-2 ${
                        isActive
                          ? "font-semibold after:absolute after:inset-x-3 after:-bottom-[9px] after:h-[3px] after:rounded-full after:bg-[var(--tier-1)]"
                          : "text-brand-ink/80 hover:bg-white/10 hover:text-brand-ink"
                      }`
                    }
                  >
                    {n.label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
          <ThemeButton className="ml-auto lg:ml-1" />
          <button
            className="rounded-md border border-white/25 px-3 py-1.5 text-[15px] lg:hidden"
            aria-expanded={open}
            aria-controls="mobile-nav"
            onClick={() => setOpen((v) => !v)}
          >
            {open ? "Close" : "Menu"}
          </button>
        </div>
        {open && (
          <nav id="mobile-nav" aria-label="Main" className="border-t border-white/15 lg:hidden">
            <ul className="mx-auto flex max-w-7xl flex-col px-2 py-2">
              {NAV.map((n) => (
                <li key={n.to}>
                  <NavLink
                    to={n.to}
                    end={n.end}
                    className={({ isActive }) =>
                      `block rounded-md px-3 py-3 text-[17px] ${isActive ? "bg-white/10 font-semibold" : "text-brand-ink/90"}`
                    }
                  >
                    {n.label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </header>
      <main id="main" className="flex-1">
        <Outlet />
      </main>
      <Footer />
      <ScrollRestoration />
    </div>
  );
}

function Footer() {
  const [theme, setTheme] = useTheme();
  return (
    <footer className="mt-20 border-t border-line bg-surface-2/60">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 text-[14px] text-ink-soft md:grid-cols-[1fr_auto] md:px-6">
        <div className="max-w-2xl space-y-2.5">
          <p>
            <span className="display text-[19px] text-ink">Pitchquake</span> shows how every goal moves every team's
            chances, by playing out the rest of the competition tens of thousands of times. A sibling of{" "}
            <a className="link" href="https://puckquake.com">
              Puckquake
            </a>
            .
          </p>
          <p>
            Scores from football-data.org. Replay goal times and scorers from Wikipedia, which cites UEFA's official
            match summaries. Pitchquake is an independent project, not affiliated with or endorsed by UEFA, the Premier
            League, or any club.
          </p>
        </div>
        <div className="flex flex-col gap-4">
          <ul className="flex flex-wrap gap-x-5 gap-y-1.5 md:flex-col">
            <li>
              <Link className="hover:text-ink" to="/how-it-works">
                How it works
              </Link>
            </li>
            <li>
              <Link className="hover:text-ink" to="/replay">
                Replays
              </Link>
            </li>
            <li>
              <a className="hover:text-ink" href="https://github.com/yasher3413/Pitchquake">
                Source code
              </a>
            </li>
          </ul>
          <fieldset>
            <legend className="mb-1.5 text-[13px]">Theme</legend>
            <div className="inline-flex rounded-md border border-line-strong bg-surface p-0.5">
              {(["system", "light", "dark"] as ThemePref[]).map((t) => (
                <label
                  key={t}
                  className={`cursor-pointer rounded-[5px] px-2.5 py-1 text-[13px] has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent ${
                    theme === t ? "bg-ink text-bg" : "text-ink-soft hover:text-ink"
                  }`}
                >
                  <input
                    type="radio"
                    name="theme"
                    value={t}
                    checked={theme === t}
                    onChange={() => setTheme(t)}
                    className="sr-only"
                  />
                  {t === "system" ? "Device" : t === "light" ? "Light" : "Dark"}
                </label>
              ))}
            </div>
          </fieldset>
        </div>
      </div>
    </footer>
  );
}
