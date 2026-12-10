import { Link } from "react-router";
import { Tri } from "./Tri";
import type { Quake, Team, Tier } from "../api/types";
import { direction, keyChange, magnitude, pct, pp } from "../lib/format";
import { TeamChip } from "./TeamChip";

/** One goal in a feed: its magnitude, who scored, and the biggest swings
 * across the whole league. */
export function QuakeLine({
  q,
  teams,
  tiers,
  fixture,
  fresh = false,
  movers = 3,
}: {
  q: Quake;
  teams: Map<number, Team>;
  tiers: Tier[];
  fixture?: { home: number; away: number };
  fresh?: boolean;
  movers?: number;
}) {
  const keys = tiers.map((t) => t.key);
  const scorer = teams.get(q.team);
  const moved = q.deltas
    .map((d) => ({ d, k: keyChange(d.before, d.after, keys) }))
    .filter((x) => direction(x.k.change) !== "flat")
    .slice(0, movers);
  const home = fixture ? teams.get(fixture.home) : undefined;
  const away = fixture ? teams.get(fixture.away) : undefined;
  const big = q.magnitude >= 5;
  return (
    <Link
      to={`/quake/${q.id}`}
      className={`grid grid-cols-[3.1rem_1fr] gap-3 rounded-[var(--radius)] px-2 py-2.5 hover:bg-turf-2 ${fresh ? "flare" : ""}`}
    >
      <div className="text-right">
        <div
          className={`display text-[32px] leading-none ${
            q.magnitude < 1 ? "font-semibold text-ink-soft" : big ? "text-amber" : "text-ink"
          }`}
          aria-label={`Magnitude ${magnitude(q.magnitude)}`}
        >
          {magnitude(q.magnitude)}
        </div>
      </div>
      <div className="min-w-0">
        <div className="flex items-baseline gap-2 text-[14px]">
          <span className="display text-[17px] text-amber">{q.label}</span>
          <span className="truncate font-semibold">
            {q.scorer ?? "Goal"}
            {q.own_goal ? " (own goal)" : q.penalty ? " (pen.)" : ""}
          </span>
          {scorer && <span className="shrink-0 text-[12px] text-ink-soft">for {scorer.name}</span>}
        </div>
        {home && away && (
          <div className="text-[12px] text-ink-soft">
            {home.name} {q.score[0]}
            {"–"}
            {q.score[1]} {away.name}
          </div>
        )}
        <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[12px] tabular-nums">
          {moved.map(({ d, k }) => {
            const t = tiers.find((x) => x.key === k.key)!;
            return (
              <li key={d.team} className="inline-flex items-center gap-1">
                <TeamChip team={teams.get(d.team)} link={false} size={8} className="[&_.display]:text-[14px]" />
                <span className={`inline-flex items-center gap-0.5 ${k.good ? "up" : "down"}`}>
                  <Tri up={k.change > 0} size={7} /> {pp(k.change)}
                </span>
                <span className="text-ink-soft">
                  {t.short} {pct(d.after[k.key])}
                </span>
              </li>
            );
          })}
          {moved.length === 0 && <li className="text-ink-soft">No team's odds moved by 0.1 points</li>}
        </ul>
      </div>
    </Link>
  );
}
