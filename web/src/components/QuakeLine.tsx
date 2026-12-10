import { Link } from "react-router";
import { Change, outcomeNow } from "./Change";
import type { Quake, Team, Tier } from "../api/types";
import { direction, goalWhen, keyChange, magnitude } from "../lib/format";
import { Chip } from "./TeamChip";

/** One goal in a feed: who scored, its magnitude, and the clubs it moved most. */
export function QuakeLine({
  q,
  teams,
  tiers,
  fixture,
  fresh = false,
  movers = 3,
  focus,
}: {
  q: Quake;
  teams: Map<number, Team>;
  tiers: Tier[];
  fixture?: { home: number; away: number };
  fresh?: boolean;
  movers?: number;
  /** A club to list first, e.g. the club whose page this is. */
  focus?: number;
}) {
  const keys = tiers.map((t) => t.key);
  const scorer = teams.get(q.team);
  const all = q.deltas
    .map((d) => ({ d, k: keyChange(d.before, d.after, keys) }))
    .filter((x) => direction(x.k.change) !== "flat" || x.d.team === focus);
  const mine = all.find((x) => x.d.team === focus);
  const moved = mine ? [mine, ...all.filter((x) => x !== mine).slice(0, movers - 1)] : all.slice(0, movers);
  const home = fixture ? teams.get(fixture.home) : undefined;
  const away = fixture ? teams.get(fixture.away) : undefined;
  const big = q.magnitude >= 5;
  return (
    <Link
      to={`/quake/${q.id}`}
      className={`grid grid-cols-[3.4rem_1fr] gap-3 rounded-[var(--radius)] px-2 py-3 hover:bg-surface-2 ${fresh ? "flare" : ""}`}
    >
      <div className="text-center">
        <div
          className={`score text-[30px] ${q.magnitude < 1 ? "text-ink-soft" : big ? "text-gold" : "text-ink"}`}
          aria-label={`Magnitude ${magnitude(q.magnitude)}`}
        >
          {magnitude(q.magnitude)}
        </div>
        <div className="text-[11px] text-ink-soft" aria-hidden>
          magnitude
        </div>
      </div>
      <div className="min-w-0">
        <div className="text-[15px] leading-snug">
          {q.scorer ? (
            <>
              <span className="font-bold">{q.label}</span>{" "}
              <span className="font-semibold">
                {q.scorer}
                {q.own_goal ? " (own goal)" : q.penalty ? " (penalty)" : ""}
              </span>
              {scorer && <span className="text-ink-soft"> for {scorer.name}</span>}
            </>
          ) : (
            <>
              <span className="font-semibold">Goal for {scorer?.name ?? "a club"}</span>{" "}
              <span className="text-ink-soft">{goalWhen(q)}</span>
            </>
          )}
        </div>
        {home && away && (
          <div className="text-[13px] text-ink-soft">
            {home.name} {q.score[0]}–{q.score[1]} {away.name}
          </div>
        )}
        <ul className="mt-1.5 space-y-0.5 text-[13px]">
          {moved.map(({ d, k }) => {
            const t = tiers.find((x) => x.key === k.key)!;
            const team = teams.get(d.team);
            return (
              <li key={d.team} className="flex items-center gap-1.5">
                {team && <Chip color={team.color} size={9} />}
                <span className="truncate">{team?.name}</span>
                <Change change={k.change} good={k.good} />
                <span className="shrink-0 text-ink-soft">{outcomeNow(t, tiers, d.after[k.key])}</span>
              </li>
            );
          })}
          {moved.length === 0 && <li className="text-ink-soft">No club's chances moved by more than 0.1 points.</li>}
        </ul>
      </div>
    </Link>
  );
}
