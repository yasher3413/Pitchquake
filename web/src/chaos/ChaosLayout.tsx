import { useState, type ReactNode } from "react";
import type { Quake, TableRow, Team, Tier } from "../api/types";
import { LeagueTable, type RowDelta } from "../components/LeagueTable";
import { MatchTile, type MatchView } from "../components/MatchTile";
import { QuakeLine } from "../components/QuakeLine";
import { TierKey } from "../components/OddsBar";
import { keyChange } from "../lib/format";
import { useMedia, WIDE } from "../lib/useMedia";

type Tab = "matches" | "table" | "quakes";

/** Matchday Chaos: every match, the live table, and the quake feed at once. */
export function ChaosLayout({
  header,
  transport,
  dock,
  matches,
  rows,
  teams,
  tiers,
  quakes,
  latest,
  fixtures,
  emptyFeed,
}: {
  header: ReactNode;
  /** Controls above the panels on wide screens. */
  transport?: ReactNode;
  /** Controls fixed to the bottom of the screen on phones. */
  dock?: ReactNode;
  matches: MatchView[];
  rows: TableRow[];
  teams: Map<number, Team>;
  tiers: Tier[];
  /** Goals so far, newest first. */
  quakes: Quake[];
  /** The goal that just happened, if any: its match flares and its swings show in the table. */
  latest?: Quake | null;
  fixtures: Map<number, { home: number; away: number }>;
  emptyFeed?: ReactNode;
}) {
  const [tab, setTab] = useState<Tab>("table");
  const wide = useMedia(WIDE, true);
  const keys = tiers.map((t) => t.key);
  const deltas = new Map<number, RowDelta>();
  if (latest) {
    for (const d of latest.deltas) deltas.set(d.team, keyChange(d.before, d.after, keys));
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
          <MatchTile
            key={m.id}
            m={m}
            teams={teams}
            flareKey={latest && latest.fixture === m.id ? latest.id : null}
            scoring={latest && latest.fixture === m.id ? latest.team : null}
          />
        ))}
      </div>
    </section>
  );
  const tablePanel = (
    <section aria-labelledby="chaos-table" className="min-w-0">
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h2 id="chaos-table" className="display text-[22px]">
          Live table
        </h2>
        <span className="text-[12px] text-ink-soft">As it stands, with odds from here</span>
      </div>
      <LeagueTable
        rows={rows}
        teams={teams}
        tiers={tiers}
        compact
        deltas={deltas}
        deltaKey={latest?.id}
        hot={hot}
        caption="Live table as it stands"
      />
      <TierKey tiers={tiers} className="mt-3" />
    </section>
  );
  const feedPanel = (
    <section aria-labelledby="chaos-feed" className="min-w-0">
      <h2 id="chaos-feed" className="display mb-2 text-[22px]">
        Quakes
      </h2>
      {quakes.length === 0 ? (
        emptyFeed ?? <p className="text-[14px] text-ink-soft">No goals yet. Every goal will land here with the odds it moved.</p>
      ) : (
        <ol aria-live="polite" className="divide-y divide-chalk">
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
    <div className={`mx-auto max-w-7xl px-4 pt-5 md:px-6 lg:pb-10 ${dock && !wide ? "pb-36" : "pb-10"}`}>
      {header}
      {wide && transport && (
        <div className="mt-4 rounded-[var(--radius)] border border-chalk bg-turf px-4 py-3">{transport}</div>
      )}
      {!wide && dock && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-chalk bg-night/95 px-3 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-1.5 backdrop-blur">
          {dock}
        </div>
      )}

      {/* Phones: one panel at a time. */}
      {!wide && (
      <>
      <div role="tablist" aria-label="Matchday panels" className="mt-4 grid grid-cols-3 gap-1 rounded-[var(--radius)] bg-turf p-1">
        {(["matches", "table", "quakes"] as Tab[]).map((k) => (
          <button
            key={k}
            role="tab"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            className={`rounded-[4px] py-2 text-[14px] ${tab === k ? "bg-turf-2 font-semibold text-ink" : "text-ink-soft"}`}
          >
            {k === "quakes" ? `Quakes${quakes.length ? ` (${quakes.length})` : ""}` : k === "matches" ? "Matches" : "Table"}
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
      <div className="mt-6 grid gap-6 grid-cols-[minmax(250px,0.8fr)_minmax(0,1.2fr)_minmax(280px,0.9fr)] xl:grid-cols-[minmax(380px,1fr)_minmax(0,1.15fr)_minmax(300px,0.9fr)]">
        {matchesPanel}
        {tablePanel}
        <div className="sticky top-20 max-h-[calc(100dvh-8rem)] overflow-y-auto">{feedPanel}</div>
      </div>
      )}
    </div>
  );
}
