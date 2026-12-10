import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, ScrollRestoration, useLocation } from "react-router";

const NAV = [
  { to: "/", label: "Table", end: true },
  { to: "/matchday", label: "Matchday" },
  { to: "/replay", label: "Replay" },
  { to: "/premier-league", label: "Premier League" },
  { to: "/how-it-works", label: "How it works" },
];

export function Wordmark() {
  return (
    <Link to="/" className="group inline-flex items-center gap-2" aria-label="Pitchquake home">
      <svg viewBox="0 0 32 32" className="h-7 w-7" aria-hidden>
        <circle cx="16" cy="16" r="9" fill="none" stroke="var(--ink)" strokeWidth="2" />
        <path
          d="M3 16h7l2.5-6 3 12 3-9 2 3H29"
          fill="none"
          stroke="var(--amber)"
          strokeWidth="2.4"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      </svg>
      <span className="display text-[28px] tracking-tight text-ink group-hover:text-amber">Pitchquake</span>
    </Link>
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
    <div className="pitch-bg flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-2 focus:z-50 focus:bg-turf focus:px-3 focus:py-2"
      >
        Skip to content
      </a>
      <header className="sticky top-0 z-40 border-b border-chalk bg-night/90 backdrop-blur supports-[backdrop-filter]:bg-night/75">
        <div className="mx-auto flex max-w-7xl items-center gap-6 px-4 py-2.5 md:px-6">
          <Wordmark />
          <nav aria-label="Main" className="ml-auto hidden md:block">
            <ul className="flex items-center gap-1 text-[14px]">
              {NAV.map((n) => (
                <li key={n.to}>
                  <NavLink
                    to={n.to}
                    end={n.end}
                    className={({ isActive }) =>
                      `rounded-[var(--radius)] px-3 py-1.5 ${isActive ? "bg-turf-2 font-semibold text-ink" : "text-ink-soft hover:text-ink"}`
                    }
                  >
                    {n.label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
          <button
            className="ml-auto rounded-[var(--radius)] border border-chalk px-3 py-1.5 text-[14px] md:hidden"
            aria-expanded={open}
            aria-controls="mobile-nav"
            onClick={() => setOpen((v) => !v)}
          >
            {open ? "Close" : "Menu"}
          </button>
        </div>
        {open && (
          <nav id="mobile-nav" aria-label="Main" className="border-t border-chalk md:hidden">
            <ul className="mx-auto flex max-w-7xl flex-col px-4 py-2">
              {NAV.map((n) => (
                <li key={n.to}>
                  <NavLink
                    to={n.to}
                    end={n.end}
                    className={({ isActive }) =>
                      `block rounded-[var(--radius)] px-2 py-2.5 text-[16px] ${isActive ? "font-semibold text-amber" : "text-ink"}`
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
  return (
    <footer className="mt-16 border-t border-chalk">
      <div className="mx-auto grid max-w-7xl gap-6 px-4 py-8 text-[13px] text-ink-soft md:grid-cols-[1fr_auto] md:px-6">
        <div className="max-w-2xl space-y-2">
          <p>
            <span className="display text-[18px] text-ink">Pitchquake</span>, a sibling of{" "}
            <a className="underline hover:text-ink" href="https://puckquake.com">
              Puckquake
            </a>
            . Odds come from simulating the rest of the league phase tens of thousands of times after
            every goal.
          </p>
          <p>
            Data from football-data.org; replay goal times from Wikipedia, which cites UEFA's official match
            summaries. Pitchquake is an independent project, not affiliated with or endorsed by UEFA or any
            club.
          </p>
        </div>
        <ul className="flex gap-4 md:flex-col md:gap-1.5">
          <li>
            <Link className="hover:text-ink" to="/how-it-works">
              How it works
            </Link>
          </li>
          <li>
            <Link className="hover:text-ink" to="/replay">
              Replay
            </Link>
          </li>
          <li>
            <a className="hover:text-ink" href="https://github.com/yasher3413/Pitchquake">
              Source
            </a>
          </li>
        </ul>
      </div>
    </footer>
  );
}
