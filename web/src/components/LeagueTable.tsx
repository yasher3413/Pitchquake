import { useFlip } from "../lib/useFlip";
import { Tri } from "./Tri";
import type { TableRow, Team, Tier } from "../api/types";
import { direction, pct, pp } from "../lib/format";
import { OddsBar } from "./OddsBar";
import { TeamChip } from "./TeamChip";
import { colProb, colTitle, headlineCols } from "../lib/league";

export interface RowDelta {
  key: string;
  change: number;
  good: boolean;
}

/** The league table with every team's odds. Rows are in table order; a chalk
 * line marks where each outcome band ends. */
export function LeagueTable({
  rows,
  teams,
  tiers,
  compact = false,
  deltas,
  hot,
  mine,
  deltaKey,
  caption,
  columns,
  bar = true,
}: {
  rows: TableRow[];
  teams: Map<number, Team>;
  tiers: Tier[];
  compact?: boolean;
  /** Changes to show beside teams, e.g. the latest quake's swings. */
  deltas?: Map<number, RowDelta>;
  /** Teams to emphasize, e.g. the two sides in the match that just scored. */
  hot?: Set<number>;
  /** The visitor's club. */
  mine?: number | null;
  /** Changes whenever new deltas arrive, so their animation replays. */
  deltaKey?: string | null;
  caption?: string;
  /** Cumulative outcomes to show as numbers (a domestic league's title, top
   * 4, relegation). Defaults to one column per tier. */
  columns?: Tier[];
  bar?: boolean;
}) {
  const register = useFlip(rows.map((r) => r.team));
  const cuts = new Set(tiers.slice(0, -1).map((t) => t.to));
  const shown = compact ? headlineCols(tiers, columns) : columns?.length ? columns : tiers;
  const showBar = bar && !compact;
  const grid = {
    gridTemplateColumns: compact
      ? `1.6rem minmax(0,1fr) 2.1rem repeat(${shown.length}, 3.4rem)`
      : `2rem minmax(9rem,1.4fr) 1.8rem 2.6rem 2.4rem ${showBar ? "minmax(4rem,1.2fr) " : ""}repeat(${shown.length}, 4.1rem)`,
  };
  const head = "text-[12px] font-medium text-ink-soft";
  return (
    <div className="w-full">
      <div role="table" aria-label={caption ?? "League table with each team's chances"}>
        <div role="rowgroup">
          <div role="row" style={grid} className="grid items-end gap-x-2 border-b border-line-strong px-2 pb-2">
            <span role="columnheader" className={`${head} text-right`}>
              <span className="sr-only">Position</span>#
            </span>
            <span role="columnheader" className={head}>
              Club
            </span>
            {!compact && (
              <span role="columnheader" className={`${head} text-right`} title="Matches played">
                P
              </span>
            )}
            {!compact && (
              <span role="columnheader" className={`${head} text-right`} title="Goal difference">
                GD
              </span>
            )}
            <span role="columnheader" className={`${head} text-right`} title="Points">
              Pts
            </span>
            {showBar && (
              <span role="columnheader" className={head}>
                Chances
              </span>
            )}
            {shown.map((c) => (
              <span role="columnheader" key={c.key} className={`${head} text-right leading-tight`} title={c.label}>
                {colTitle(c, tiers)}
              </span>
            ))}
          </div>
        </div>
        <ol role="rowgroup" className="relative">
          {rows.map((r, i) => {
            const team = teams.get(r.team);
            const pos = i + 1;
            const d = deltas?.get(r.team);
            const isHot = hot?.has(r.team);
            const isMine = mine === r.team;
            const gd = r.gd ?? r.gf - r.ga;
            const moved = d && direction(d.change) !== "flat";
            return (
              <li
                key={r.team}
                ref={register(r.team)}
                role="row"
                style={grid}
                className={`relative grid items-center gap-x-2 border-b border-line/70 px-2 ${compact ? "py-[7px]" : "py-2"} text-[14px] ${
                  isMine ? "bg-highlight font-semibold" : isHot ? "bg-surface-2" : ""
                } ${cuts.has(pos - 1) && pos > 1 ? "cut-line" : ""}`}
              >
                <span role="cell" className="text-right text-ink-soft">
                  {r.rank}
                </span>
                <span role="cell" className="flex min-w-0 items-center gap-1.5">
                  <TeamChip team={team} strong={isMine} />
                  {compact && moved && d && (
                    <span
                      key={`${deltaKey ?? ""}-${r.team}`}
                      className={`rise inline-flex shrink-0 items-center gap-0.5 text-[12px] font-semibold ${d.good ? "good" : "bad"}`}
                    >
                      <Tri up={d.good} size={7} />
                      {pp(d.good ? Math.abs(d.change) : -Math.abs(d.change), Math.abs(d.change) < 0.0095 ? 1 : 0)}
                    </span>
                  )}
                </span>
                {!compact && (
                  <span role="cell" className="text-right text-ink-soft">
                    {r.played}
                  </span>
                )}
                {!compact && (
                  <span role="cell" className="text-right text-ink-soft">
                    {gd > 0 ? `+${gd}` : gd < 0 ? `−${-gd}` : "0"}
                  </span>
                )}
                <span role="cell" className="text-right font-semibold">
                  {r.points}
                </span>
                {showBar && (
                  <span role="cell" className="relative">
                    <OddsBar odds={r.odds} tiers={tiers} height={8} />
                  </span>
                )}
                {shown.map((c) => {
                  const v = colProb(r.odds, tiers, c);
                  const hit =
                    !compact && moved && d && tiers.find((t) => t.key === d.key)?.from === c.from && tiers.find((t) => t.key === d.key)?.to === c.to;
                  const settled = (v ?? 0) < 0.005 || (v ?? 0) > 0.995;
                  return (
                    <span role="cell" key={c.key} className="relative text-right">
                      {hit && d && (
                        <span
                          key={`${deltaKey ?? ""}-${r.team}`}
                          className={`rise absolute right-full top-1/2 mr-1 inline-flex -translate-y-1/2 items-center gap-0.5 whitespace-nowrap text-[12px] font-semibold ${d.good ? "good" : "bad"}`}
                        >
                          <Tri up={d.good} size={7} />
                          {pp(d.good ? Math.abs(d.change) : -Math.abs(d.change), Math.abs(d.change) < 0.0095 ? 1 : 0)}
                        </span>
                      )}
                      <span className={settled && !isMine ? "text-ink-soft" : ""}>{pct(v)}</span>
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
