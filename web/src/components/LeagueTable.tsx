import { useFlip } from "../lib/useFlip";
import { Tri } from "./Tri";
import type { TableRow, Team, Tier } from "../api/types";
import { direction, pct, pp } from "../lib/format";
import { OddsBar, tierColor } from "./OddsBar";
import { TeamChip } from "./TeamChip";
import { colProb, headlineCols } from "../lib/league";

export interface RowDelta {
  key: string;
  change: number;
  good: boolean;
}

/** The league table with every team's odds. Rows are ordered as given (the
 * table as it stands); chalk lines mark where each outcome tier ends. */
export function LeagueTable({
  rows,
  teams,
  tiers,
  compact = false,
  deltas,
  hot,
  deltaKey,
  caption,
  columns,
}: {
  rows: TableRow[];
  teams: Map<number, Team>;
  tiers: Tier[];
  compact?: boolean;
  /** Changes to show beside teams, e.g. the latest quake's swings. */
  deltas?: Map<number, RowDelta>;
  /** Teams to emphasize, e.g. the two sides in the match that just scored. */
  hot?: Set<number>;
  /** Changes whenever new deltas arrive, so their animation replays. */
  deltaKey?: string | null;
  caption?: string;
  /** Cumulative outcomes to show as numbers (a domestic league's title, top
   * 4, relegation). Defaults to one column per tier. */
  columns?: Tier[];
}) {
  const register = useFlip(rows.map((r) => r.team));
  const cuts = new Set(tiers.slice(0, -1).map((t) => t.to));
  const shown = compact ? headlineCols(tiers, columns) : columns?.length ? columns : tiers;
  const grid = {
    gridTemplateColumns: compact
      ? `1.5rem minmax(3.4rem,1fr) 1.9rem 2rem minmax(3rem,2fr) repeat(${shown.length}, 2.7rem)`
      : `1.8rem minmax(6rem,1.3fr) 1.6rem 2.2rem 2.4rem minmax(5rem,2fr) repeat(${shown.length}, 3.2rem)`,
  };
  const cols = "";
  const tierIndex = (c: Tier) => tiers.findIndex((t) => t.from === c.from && t.to === c.to);
  const head = "text-[11px] font-medium text-ink-soft";
  return (
    <div className="w-full">
    <div role="table" aria-label={caption ?? "League table with qualification odds"}>
      <div role="rowgroup">
        <div role="row" style={grid} className={`grid ${cols} items-end gap-x-2 border-b border-chalk px-2 pb-1.5`}>
          <span role="columnheader" className={head}>
            <span className="sr-only">Position</span>#
          </span>
          <span role="columnheader" className={head}>
            Team
          </span>
          {!compact && (
            <span role="columnheader" className={`${head} text-right`} title="Played">
              P
            </span>
          )}
          <span role="columnheader" className={`${head} text-right`} title="Goal difference">
            GD
          </span>
          <span role="columnheader" className={`${head} text-right`} title="Points">
            Pts
          </span>
          <span role="columnheader" className={head}>
            Odds
          </span>
          {shown.map((c) => {
            const ti = tierIndex(c);
            return (
              <span role="columnheader" key={c.key} className={`${head} inline-flex items-center justify-end gap-1`} title={c.label}>
                {!compact && ti >= 0 && (
                  <span className="inline-block h-1.5 w-1.5 rounded-full" style={{ background: tierColor(ti, tiers.length) }} />
                )}
                {c.short}
              </span>
            );
          })}
        </div>
      </div>
      <ol role="rowgroup" className="relative">
        {rows.map((r, i) => {
          const team = teams.get(r.team);
          const pos = i + 1;
          const d = deltas?.get(r.team);
          const isHot = hot?.has(r.team);
          const gd = r.gd ?? r.gf - r.ga;
          return (
            <li
              key={r.team}
              ref={register(r.team)}
              role="row"
              style={grid}
              className={`relative grid ${cols} items-center gap-x-2 px-2 ${compact ? "py-[3px]" : "py-[7px]"} text-[13px] ${
                pos % 2 === 0 ? "bg-white/[0.015]" : ""
              } ${isHot ? "bg-amber/[0.07]" : ""} ${cuts.has(pos - 1) && pos > 1 ? "chalk-line" : ""}`}
            >
              <span role="cell" className="text-right tabular-nums text-ink-soft">
                {r.rank}
              </span>
              <span role="cell" className="min-w-0">
                <TeamChip team={team} showName={!compact} />
              </span>
              {!compact && (
                <span role="cell" className="text-right tabular-nums text-ink-soft">
                  {r.played}
                </span>
              )}
              <span role="cell" className="text-right tabular-nums text-ink-soft">
                {gd > 0 ? `+${gd}` : gd < 0 ? `−${-gd}` : "0"}
              </span>
              <span role="cell" className="display text-right text-[17px]">
                {r.points}
              </span>
              <span role="cell" className="relative">
                <OddsBar odds={r.odds} tiers={tiers} height={compact ? 7 : 9} />
              </span>
              {shown.map((c, ci) => {
                const v = colProb(r.odds, tiers, c);
                const moved = d && direction(d.change) !== "flat";
                const hit = moved && (compact ? ci === 0 : tiers.find((t) => t.key === d!.key)?.from === c.from && tiers.find((t) => t.key === d!.key)?.to === c.to);
                return (
                  <span role="cell" key={c.key} className="relative text-right tabular-nums">
                    {compact && ci === 0 && moved && d && (
                      <span
                        key={`${deltaKey ?? ""}-${r.team}`}
                        className={`rise display absolute right-full top-1/2 mr-1 inline-flex -translate-y-1/2 items-center gap-0.5 rounded-[3px] bg-night/90 px-1 text-[14px] ${d.good ? "up" : "down"}`}
                      >
                        <Tri up={d.change > 0} size={7} />
                        {pp(d.change, Math.abs(d.change) < 0.0095 ? 1 : 0)}
                      </span>
                    )}
                    <span
                      className={
                        !compact && hit && d
                          ? `font-semibold ${d.good ? "up" : "down"}`
                          : (v ?? 0) < 0.005 || (v ?? 0) > 0.995
                            ? "text-ink-soft/70"
                            : ""
                      }
                    >
                      {pct(v)}
                    </span>
                  </span>
                );
              })}
            </li>
          );
        })}
      </ol>
    </div>
      <ul className="sr-only">
        {tiers.map((t) => (
          <li key={t.key}>
            Positions {t.from} to {t.to}: {t.label}.
          </li>
        ))}
      </ul>
    </div>
  );
}
