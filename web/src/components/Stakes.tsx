import type { Outcome, Team, Tier, TierOdds } from "../api/types";
import { pct } from "../lib/format";
import { colProb, colTitle } from "../lib/league";
import { TeamChip } from "./TeamChip";

const OUTCOMES: Outcome[] = ["home", "draw", "away"];

/** For each club with something riding on a match, its chance of the
 * outcome most in play for it after each result. Biggest swing first. */
export function Stakes({
  given,
  teams,
  tiers,
  home,
  away,
  mine,
  limit = 8,
}: {
  /** outcome -> team id -> odds */
  given: Partial<Record<Outcome, Record<string, TierOdds>>>;
  teams: Map<number, Team>;
  tiers: Tier[];
  home: Team | undefined;
  away: Team | undefined;
  mine?: number | null;
  limit?: number;
}) {
  const cols: Tier[] = tiers.slice(0, -1).map((t) => ({ ...t, from: 1, key: `top${t.to}` }));
  const ids = Object.keys(given.home ?? given.draw ?? given.away ?? {});
  const rows = ids
    .map((id) => {
      let best = cols[0];
      let spread = -1;
      for (const c of cols) {
        const vals = OUTCOMES.map((o) => colProb(given[o]?.[id], tiers, c)).filter((v): v is number => v != null);
        const s = vals.length ? Math.max(...vals) - Math.min(...vals) : 0;
        if (s > spread) {
          spread = s;
          best = c;
        }
      }
      return { id: Number(id), col: best, spread };
    })
    .filter((r) => r.spread >= 0.01 || r.id === mine)
    .sort((a, b) => (b.id === mine ? 1 : 0) - (a.id === mine ? 1 : 0) || b.spread - a.spread)
    .slice(0, limit);

  if (rows.length === 0) {
    return <p className="note">No club's chances move by more than a point on this result.</p>;
  }
  const th = "px-1.5 py-2 text-right text-[13px] font-medium leading-tight text-ink-soft sm:px-2";
  const side = (t: Team | undefined) => (
    <>
      <span className="sm:hidden">{t?.code} win</span>
      <span className="hidden sm:inline">If {t?.name} win</span>
    </>
  );
  return (
    <div className="-mx-2">
      <table className="w-full text-[14px]">
        <caption className="sr-only">Each club's chance after each result</caption>
        <thead>
          <tr className="border-b border-line-strong">
            <th className="px-2 py-2 text-left text-[13px] font-medium text-ink-soft">Club, and its chance of</th>
            <th className={th}>{side(home)}</th>
            <th className={th}>Draw</th>
            <th className={th}>{side(away)}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const vals = OUTCOMES.map((o) => colProb(given[o]?.[String(r.id)], tiers, r.col));
            const hi = Math.max(...vals.map((v) => v ?? 0));
            const lo = Math.min(...vals.map((v) => v ?? 0));
            return (
              <tr key={r.id} className={`border-b border-line/70 ${r.id === mine ? "bg-highlight" : ""}`}>
                <td className="px-2 py-2">
                  <span className="flex flex-col sm:flex-row sm:flex-wrap sm:items-baseline sm:gap-x-2">
                    <TeamChip team={teams.get(r.id)} strong={r.id === mine} />
                    <span className="text-[13px] text-ink-soft">{colTitle(r.col, tiers).toLowerCase()}</span>
                  </span>
                </td>
                {vals.map((v, i) => (
                  <td
                    key={OUTCOMES[i]}
                    className={`px-1.5 py-2 text-right sm:px-2 ${hi - lo >= 0.01 && v === hi ? "font-semibold good" : hi - lo >= 0.01 && v === lo ? "font-semibold bad" : ""}`}
                  >
                    {pct(v)}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
