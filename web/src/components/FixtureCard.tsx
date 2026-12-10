import { useState } from "react";
import type { Fixture, Outcome, Team, Tier } from "../api/types";
import { kickoff, pct } from "../lib/format";
import { Chip, TeamChip } from "./TeamChip";

const OUTCOMES: Outcome[] = ["home", "draw", "away"];

/** A fixture with win/draw/loss chances and, on request, what each result
 * does to the teams with the most riding on it. */
export function FixtureCard({
  f,
  teams,
  tiers,
  stakesOpen = false,
  timeOnly = false,
}: {
  f: Fixture;
  teams: Map<number, Team>;
  tiers: Tier[];
  stakesOpen?: boolean;
  /** Under a day heading, show only the kickoff time. */
  timeOnly?: boolean;
}) {
  const [open, setOpen] = useState(stakesOpen);
  const h = teams.get(f.home);
  const a = teams.get(f.away);
  const stakes = f.stakes ?? [];
  const status =
    f.status === "LIVE"
      ? f.clock
      : f.status === "FINISHED"
        ? "Full time"
        : f.status === "PENDING"
          ? "Result pending"
          : timeOnly
            ? new Date(f.utc).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })
            : kickoff(f.utc);
  return (
    <div className="py-2.5">
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
        <TeamChip team={h} className="justify-self-start" />
        <span className="display text-center text-[20px] tabular-nums">
          {f.score ? `${f.score[0]}–${f.score[1]}` : <span className="text-[13px] font-normal text-ink-soft" style={{ fontStretch: "100%" }}>v</span>}
        </span>
        <TeamChip team={a} className="justify-self-end" />
      </div>
      <div className="mt-1 flex items-center justify-between text-[12px] text-ink-soft">
        <span className="inline-flex items-center gap-1.5">
          {f.status === "LIVE" && <span className="live-dot h-1.5 w-1.5 rounded-full bg-down" aria-hidden />}
          {status}
        </span>
        {f.probs && (
          <span className="tabular-nums" title={`${h?.name} win, draw, ${a?.name} win`}>
            {pct(f.probs[0])} / {pct(f.probs[1])} / {pct(f.probs[2])}
          </span>
        )}
      </div>
      {f.probs && (
        <div className="mt-1 flex h-1 overflow-hidden rounded-full bg-chalk" aria-hidden>
          <div style={{ width: `${f.probs[0] * 100}%`, background: h?.color }} />
          <div style={{ width: `${f.probs[1] * 100}%` }} className="bg-ink-soft/40" />
          <div style={{ width: `${f.probs[2] * 100}%`, background: a?.color }} />
        </div>
      )}
      {stakes.length > 0 && (
        <div className="mt-1.5">
          <button
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            className="text-[12px] text-ink-soft underline decoration-chalk-bright underline-offset-2 hover:text-ink"
          >
            {open ? "Hide what's at stake" : `What's at stake for ${stakes.length} teams`}
          </button>
          {open && (
            <table className="mt-1.5 w-full text-[12px] tabular-nums">
              <caption className="sr-only">Each team's odds after each result</caption>
              <thead>
                <tr className="text-ink-soft">
                  <th className="py-0.5 text-left font-normal">If it ends</th>
                  <th className="text-right font-normal">{h?.code} win</th>
                  <th className="text-right font-normal">Draw</th>
                  <th className="text-right font-normal">{a?.code} win</th>
                </tr>
              </thead>
              <tbody>
                {stakes.map((s) => {
                  // Show the tier this result moves most for the team.
                  let best = tiers[0];
                  let spread = -1;
                  for (const t of tiers) {
                    const vals = OUTCOMES.map((o) => s.given[o]?.[t.key]).filter((v): v is number => v != null);
                    const sp = Math.max(...vals) - Math.min(...vals);
                    if (sp > spread) {
                      spread = sp;
                      best = t;
                    }
                  }
                  const team = teams.get(s.team);
                  return (
                    <tr key={s.team} className="border-t border-chalk/60">
                      <td className="py-1">
                        <span className="inline-flex items-center gap-1.5">
                          {team && <Chip color={team.color} size={8} />}
                          <span className="font-semibold">{team?.code}</span>
                          <span className="text-ink-soft">{best.short}</span>
                        </span>
                      </td>
                      {OUTCOMES.map((o) => (
                        <td key={o} className="text-right">
                          {pct(s.given[o]?.[best.key])}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
