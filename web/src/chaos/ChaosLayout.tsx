import { useState, type ReactNode } from "react";
import type { Fixture, Quake, TableRow, Team, Tier } from "../api/types";
import { LeagueTable, type RowDelta } from "../components/LeagueTable";
import { MatchRow } from "../components/MatchRow";
import { QuakeLine } from "../components/QuakeLine";
import { TierKey } from "../components/OddsBar";
import { cumChange } from "../lib/format";
import { useMedia, WIDE } from "../lib/useMedia";

type Tab = "matches" | "table" | "quakes";

export type MatchView = Pick<Fixture, "id" | "home" | "away" | "status" | "score" | "clock" | "utc" | "probs">;

/** Matchday Chaos: every match, the live table, and the goal feed at once. */
export function ChaosLayout({
  header,
  transport,
  dock,
  matches,
  matchHref,
  rows,
  teams,
  tiers,
  quakes,
  latest,
  fixtures,
  mine,
  emptyFeed,
}: {
  header: ReactNode;
  /** Controls above the panels on wide screens. */
  transport?: ReactNode;
  /** Controls fixed to the bottom of the screen on phones. */
  dock?: ReactNode;
  matches: MatchView[];
  matchHref: (id: number) => string;
  rows: TableRow[];
  teams: Map<number, Team>;
  tiers: Tier[];
  /** Goals so far, newest first. */
  quakes: Quake[];
  /** The goal that just happened, if any: its match lights up and its swings show in the table. */
  latest?: Quake | null;
  fixtures: Map<number, { home: number; away: number }>;
  mine?: number | null;
  emptyFeed?: ReactNode;
}) {
  const [tab, setTab] = useState<Tab>("table");
  const wide = useMedia(WIDE, true);
  const deltas = new Map<number, RowDelta>();
  if (latest) {
    for (const d of latest.deltas) {
      const c = cumChange(d.before, d.after, tiers);
      deltas.set(d.team, { key: c.label, change: c.change, good: c.good });
    }
  }
  const hot = new Set<number>();
  const lf = latest ? fixtures.get(latest.fixture) : undefined;
  if (lf) {
    hot.add(lf.home);
    hot.add(lf.away);
  }

  const matchesPanel = (
    <section aria-labelledby="chaos-matches" className="min-w-0">
      <h2 id="chaos-matches" className="display mb-2 text-[22px]">
        {matches.length} matches
      </h2>
      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
        {matches.map((m) => (
          <div key={m.id} className="card overflow-hidden !shadow-none">
            <MatchRow
              f={m}
              teams={teams}
              to={matchHref(m.id)}
              mine={mine}
              compact
              flare={latest && latest.fixture === m.id ? latest.id : null}
            />
          </div>
        ))}
      </div>
    </section>
  );
  const tablePanel = (
    <section aria-labelledby="chaos-table" className="min-w-0">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3">
        <h2 id="chaos-table" className="display text-[22px]">
          The table right now
        </h2>
        <span className="text-[13px] text-ink-soft">With each club's chances from this moment</span>
      </div>
      <LeagueTable
        rows={rows}
        teams={teams}
        tiers={tiers}
        compact
        deltas={deltas}
        deltaKey={latest?.id}
        hot={hot}
        mine={mine}
        caption="The table as it stands"
      />
      <TierKey tiers={tiers} className="mt-3" />
    </section>
  );
  const feedPanel = (
    <section aria-labelledby="chaos-feed" className="min-w-0">
      <h2 id="chaos-feed" className="display mb-1 text-[22px]">
        Goals, newest first
      </h2>
      {quakes.length === 0 ? (
        emptyFeed ?? <p className="note">No goals yet. Each one will land here with the clubs it moved.</p>
      ) : (
        <ol aria-live="polite" className="divide-y divide-line">
          {quakes.map((q, i) => (
            <li key={q.id}>
              <QuakeLine q={q} teams={teams} tiers={tiers} fixture={fixtures.get(q.fixture)} fresh={i === 0 && latest?.id === q.id} />
            </li>
          ))}
        </ol>
      )}
    </section>
  );

  return (
    <div className={`mx-auto max-w-7xl px-4 pt-5 md:px-6 lg:pb-10 ${dock && !wide ? "pb-40" : "pb-10"}`}>
      {header}
      {wide && transport && <div className="card mt-5 px-4 py-3">{transport}</div>}
      {!wide && dock && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line-strong bg-surface px-3 pb-[max(0.6rem,env(safe-area-inset-bottom))] pt-2 shadow-[0_-4px_16px_rgb(0_0_0/0.08)]">
          {dock}
        </div>
      )}

      {/* Phones: one panel at a time. */}
      {!wide && (
        <>
          <div role="tablist" aria-label="Matchday panels" className="mt-4 grid grid-cols-3 gap-1 rounded-[var(--radius)] bg-surface-2 p-1">
            {(["matches", "table", "quakes"] as Tab[]).map((k) => (
              <button
                key={k}
                role="tab"
                aria-selected={tab === k}
                onClick={() => setTab(k)}
                className={`rounded-md py-2 text-[15px] ${tab === k ? "bg-surface font-semibold text-ink shadow-sm" : "text-ink-soft"}`}
              >
                {k === "quakes" ? `Goals${quakes.length ? ` (${quakes.length})` : ""}` : k === "matches" ? "Matches" : "Table"}
              </button>
            ))}
          </div>
          <div className="mt-4">
            {tab === "matches" && matchesPanel}
            {tab === "table" && tablePanel}
            {tab === "quakes" && feedPanel}
          </div>
        </>
      )}

      {/* Wide screens: all three. */}
      {wide && (
        <div className="mt-6 grid grid-cols-[minmax(260px,0.85fr)_minmax(0,1.15fr)_minmax(280px,0.9fr)] gap-6 xl:grid-cols-[minmax(400px,1fr)_minmax(0,1.1fr)_minmax(300px,0.9fr)]">
          {matchesPanel}
          {tablePanel}
          <div className="sticky top-20 max-h-[calc(100dvh-7rem)] overflow-y-auto">{feedPanel}</div>
        </div>
      )}
    </div>
  );
}
