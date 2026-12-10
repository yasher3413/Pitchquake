import type { Team } from "../api/types";
import { pct } from "../lib/format";
import { Chip } from "./TeamChip";

export interface MatchView {
  id: number;
  home: number;
  away: number;
  score: [number, number] | null;
  status: "SCHEDULED" | "LIVE" | "FINISHED" | "PENDING";
  clock?: string | null;
  probs?: [number, number, number] | null;
  kickoff?: string;
}

/** A scoreline tile for the Matchday view. A goal makes it flare. */
export function MatchTile({
  m,
  teams,
  flareKey,
  scoring,
}: {
  m: MatchView;
  teams: Map<number, Team>;
  /** Changes when a goal lands here, restarting the flare. */
  flareKey?: string | null;
  scoring?: number | null;
}) {
  const h = teams.get(m.home);
  const a = teams.get(m.away);
  const live = m.status === "LIVE";
  const side = (t: Team | undefined, goals: number | undefined, isScorer: boolean) => (
    <div className="flex items-center justify-between gap-2">
      <span className="flex min-w-0 items-center gap-1.5">
        {t && <Chip color={t.color} size={9} />}
        <span className="display text-[17px]">{t?.code}</span>
        <span className="truncate text-[12px] text-ink-soft">{t?.name}</span>
      </span>
      <span className={`display text-[22px] tabular-nums ${isScorer ? "text-amber" : ""}`}>
        {goals ?? ""}
      </span>
    </div>
  );
  return (
    <div
      key={flareKey ?? undefined}
      className={`rounded-[var(--radius)] border border-chalk bg-turf px-2.5 py-2 ${flareKey ? "flare" : ""}`}
      aria-label={`${h?.name} ${m.score?.[0] ?? ""} ${a?.name} ${m.score?.[1] ?? ""}`}
    >
      {side(h, m.score?.[0], scoring === m.home)}
      {side(a, m.score?.[1], scoring === m.away)}
      <div className="mt-1 flex items-center justify-between text-[11px] text-ink-soft">
        <span className="inline-flex items-center gap-1.5">
          {live && <span className="live-dot inline-block h-1.5 w-1.5 rounded-full bg-down" aria-hidden />}
          {live ? m.clock : m.status === "FINISHED" ? "Full time" : m.status === "PENDING" ? "Result pending" : m.kickoff}
        </span>
        {m.probs && m.status !== "FINISHED" && (
          <span className="tabular-nums" title="Chance of a home win, draw, away win from here">
            {pct(m.probs[0])} {pct(m.probs[1])} {pct(m.probs[2])}
          </span>
        )}
      </div>
    </div>
  );
}
