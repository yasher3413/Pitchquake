import { Link } from "react-router";
import type { Quake, Team, Tier } from "../api/types";
import { direction, keyChange, magnitude, pct, pp } from "../lib/format";
import { colTitle } from "../lib/league";
import { Chip } from "./TeamChip";
import { Tri } from "./Tri";

/** Each goal of a match and the clubs it moved: bars right for good news,
 * left for bad news, longer for bigger moves. */
export function GoalRipples({
  quakes,
  teams,
  tiers,
  match,
  movers = 5,
}: {
  quakes: Quake[];
  teams: Map<number, Team>;
  tiers: Tier[];
  match: { home: number; away: number };
  movers?: number;
}) {
  const keys = tiers.map((t) => t.key);
  const rows = quakes.map((q) => ({
    q,
    moved: q.deltas
      .map((d) => ({ d, k: keyChange(d.before, d.after, keys) }))
      .filter((x) => direction(x.k.change, 0.001) !== "flat")
      .slice(0, movers),
  }));
  const scale = Math.max(0.05, ...rows.flatMap((r) => r.moved.map((m) => Math.abs(m.k.change))));
  const h = teams.get(match.home);
  const a = teams.get(match.away);
  return (
    <ol className="divide-y divide-line">
      {rows.map(({ q, moved }) => {
        const scorer = teams.get(q.team);
        return (
          <li key={q.id} className="py-4">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="score text-[22px]">{q.label}</span>
              <span className="font-semibold">
                {q.scorer ?? "Goal"}
                {q.own_goal ? " (own goal)" : q.penalty ? " (penalty)" : ""}
              </span>
              <span className="text-[14px] text-ink-soft">
                for {scorer?.name}, {h?.name} {q.score[0]}–{q.score[1]} {a?.name}
              </span>
              <Link to={`/quake/${q.id}`} className="ml-auto text-[14px] text-ink-soft hover:text-ink">
                Magnitude <span className="score text-[20px] text-ink">{magnitude(q.magnitude)}</span>
              </Link>
            </div>
            {moved.length === 0 ? (
              <p className="mt-1 text-[14px] text-ink-soft">It moved no club's chances by more than 0.1 points.</p>
            ) : (
              <ul className="mt-2 space-y-1.5">
                {moved.map(({ d, k }) => {
                  const t = teams.get(d.team);
                  const tier = tiers.find((x) => x.key === k.key);
                  const w = (Math.abs(k.change) / scale) * 50;
                  const right = k.good;
                  return (
                    <li
                      key={d.team}
                      className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 text-[14px] sm:grid-cols-[minmax(6.5rem,10rem)_minmax(0,1fr)_minmax(5.5rem,auto)]"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        {t && <Chip color={t.color} size={10} />}
                        <span className="truncate">{t?.name}</span>
                      </span>
                      <span className="relative order-last col-span-2 h-2.5 sm:order-none sm:col-span-1" aria-hidden>
                        <span className="absolute inset-y-[-3px] left-1/2 w-px bg-line-strong" />
                        <span
                          className="absolute inset-y-0 rounded-full"
                          style={{
                            background: right ? "var(--good)" : "var(--bad)",
                            width: `${Math.max(w, 0.8)}%`,
                            left: right ? "50%" : `${50 - Math.max(w, 0.8)}%`,
                          }}
                        />
                      </span>
                      <span className={`inline-flex items-center justify-end gap-1 whitespace-nowrap font-semibold ${right ? "good" : "bad"}`}>
                        <Tri up={k.change > 0} size={8} />
                        {pp(k.change)}
                        <span className="font-normal text-ink-soft">
                          {tier ? `${colTitle(tier, tiers).toLowerCase()} now ${pct(d.after[k.key])}` : ""}
                        </span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </li>
        );
      })}
    </ol>
  );
}
