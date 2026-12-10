import { motion, useReducedMotion } from "motion/react";
import { Tri } from "./Tri";
import type { TableRow, Team, Tier } from "../api/types";
import { direction, pct, pp } from "../lib/format";
import { OddsBar, tierColor } from "./OddsBar";
import { TeamChip } from "./TeamChip";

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
}) {
  const reduce = useReducedMotion();
  const cuts = new Set(tiers.slice(0, -1).map((t) => t.to));
  const tierKeys = tiers.map((t) => t.key);
  const cols = compact
    ? "grid-cols-[1.5rem_minmax(3.4rem,1fr)_1.9rem_2rem_minmax(3rem,2fr)_2.7rem_2.7rem]"
    : "grid-cols-[1.8rem_minmax(6rem,1.3fr)_1.6rem_2.2rem_2.4rem_minmax(5rem,2fr)_3.2rem_3.2rem_3.2rem]";
  const head = "text-[11px] font-medium text-ink-soft";
  return (
    <div className="w-full" role="table" aria-label={caption ?? "League table with qualification odds"}>
      <div role="rowgroup">
        <div role="row" className={`grid ${cols} items-end gap-x-2 border-b border-chalk px-2 pb-1.5`}>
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
          {compact ? (
            <>
              <span role="columnheader" className={`${head} text-right`} title={tiers[0].label}>
                Top {tiers[0].to}
              </span>
              <span role="columnheader" className={`${head} text-right`} title={`${tiers[0].label} or ${tiers[1]?.label}`}>
                Top {tiers[tiers.length - 2]?.to}
              </span>
            </>
          ) : (
            tiers.map((t, i) => (
              <span role="columnheader" key={t.key} className={`${head} inline-flex items-center justify-end gap-1`} title={t.label}>
                <span className="inline-block h-1.5 w-1.5 rounded-full" style={{ background: tierColor(i) }} />
                {t.short}
              </span>
            ))
          )}
        </div>
      </div>
      <motion.ol role="rowgroup" layout={false} className="relative">
        {rows.map((r, i) => {
          const team = teams.get(r.team);
          const pos = i + 1;
          const d = deltas?.get(r.team);
          const isHot = hot?.has(r.team);
          const gd = r.gd ?? r.gf - r.ga;
          const survive = r.odds ? tierKeys.slice(0, -1).reduce((s, k) => s + (r.odds?.[k] ?? 0), 0) : null;
          return (
            <motion.li
              key={r.team}
              role="row"
              layout={reduce ? false : "position"}
              transition={{ type: "spring", stiffness: 260, damping: 32 }}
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
              {compact ? (
                <>
                  <span role="cell" className="relative text-right tabular-nums">
                    {d && direction(d.change) !== "flat" && (
                      <span
                        key={`${deltaKey ?? ""}-${r.team}`}
                        className={`rise display absolute right-full top-1/2 mr-1 inline-flex -translate-y-1/2 items-center gap-0.5 rounded-[3px] bg-night/90 px-1 text-[14px] ${d.good ? "up" : "down"}`}
                      >
                        <Tri up={d.change > 0} size={7} />
                        {pp(d.change, Math.abs(d.change) < 0.0095 ? 1 : 0)}
                      </span>
                    )}
                    <span className={(r.odds?.[tierKeys[0]] ?? 0) < 0.005 ? "text-ink-soft/70" : ""}>{pct(r.odds?.[tierKeys[0]])}</span>
                  </span>
                  <span role="cell" className="text-right tabular-nums">
                    <span className={(survive ?? 0) > 0.995 ? "text-ink-soft" : ""}>{pct(survive)}</span>
                  </span>
                </>
              ) : (
                tiers.map((t) => (
                  <span role="cell" key={t.key} className="text-right tabular-nums">
                    {d && d.key === t.key && direction(d.change) !== "flat" ? (
                      <span className={`font-semibold ${d.good ? "up" : "down"}`}>{pct(r.odds?.[t.key])}</span>
                    ) : (
                      <span className={(r.odds?.[t.key] ?? 0) < 0.005 ? "text-ink-soft/70" : ""}>{pct(r.odds?.[t.key])}</span>
                    )}
                  </span>
                ))
              )}
            </motion.li>
          );
        })}
      </motion.ol>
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
