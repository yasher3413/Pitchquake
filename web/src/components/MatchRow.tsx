import { Link } from "react-router";
import type { Fixture, Team } from "../api/types";
import { kickoff, pct, timeOf } from "../lib/format";
import { Chip } from "./TeamChip";

/** The chances of a home win, a draw, and an away win, as one labeled bar. */
export function ChanceBar({
  probs,
  home,
  away,
  labels = true,
  className = "",
}: {
  probs: [number, number, number];
  home: Team | undefined;
  away: Team | undefined;
  labels?: boolean;
  className?: string;
}) {
  // Neutral inks, so a red kit never reads as bad news: home darkest, draw
  // lightest, away in between. The labels underneath name each part.
  const [hc, ac] = ["var(--ink)", "var(--ink-soft)"];
  const text = `${home?.name ?? "Home"} win ${pct(probs[0])}, draw ${pct(probs[1])}, ${away?.name ?? "away"} win ${pct(probs[2])}`;
  return (
    <div className={className}>
      <div className="flex h-1.5 gap-px overflow-hidden rounded-full" role="img" aria-label={text}>
        <div style={{ width: `${probs[0] * 100}%`, background: hc }} />
        <div style={{ width: `${probs[1] * 100}%` }} className="bg-line-strong" />
        <div style={{ width: `${probs[2] * 100}%`, background: ac }} />
      </div>
      {labels && (
        <div className="mt-1 flex justify-between text-[12px] text-ink-soft" aria-hidden>
          <span>
            Win <span className="font-semibold text-ink">{pct(probs[0])}</span>
          </span>
          <span>
            Draw <span className="font-semibold text-ink">{pct(probs[1])}</span>
          </span>
          <span>
            Win <span className="font-semibold text-ink">{pct(probs[2])}</span>
          </span>
        </div>
      )}
    </div>
  );
}

export function statusText(f: Pick<Fixture, "status" | "clock" | "utc">, timeOnly = false): string {
  if (f.status === "LIVE") return f.clock ?? "Live";
  if (f.status === "FINISHED") return "Full time";
  if (f.status === "PENDING") return "Awaiting result";
  return timeOnly ? timeOf(f.utc) : kickoff(f.utc);
}

/** One match in a list: both clubs, the score or kickoff, and the win, draw,
 * and loss chances. The whole row opens the match page. */
export function MatchRow({
  f,
  teams,
  to,
  mine,
  timeOnly = false,
  flare,
  compact = false,
}: {
  f: Pick<Fixture, "id" | "home" | "away" | "status" | "score" | "clock" | "utc" | "probs">;
  teams: Map<number, Team>;
  to: string;
  mine?: number | null;
  timeOnly?: boolean;
  /** Changes when a goal lands here, restarting the flare. */
  flare?: string | null;
  /** A tile in a grid of many: no labels under the chance bar. */
  compact?: boolean;
}) {
  const h = teams.get(f.home);
  const a = teams.get(f.away);
  const live = f.status === "LIVE";
  const showScore = f.score && f.status !== "SCHEDULED" && f.status !== "PENDING";
  const side = (t: Team | undefined, right = false) => (
    <span className={`flex min-w-0 items-center gap-2 ${right ? "flex-row-reverse text-right" : ""}`}>
      {t && <Chip color={t.color} size={11} />}
      <span className={`truncate ${t && t.id === mine ? "font-bold" : "font-medium"}`}>{t?.name}</span>
    </span>
  );
  return (
    <Link
      key={flare ?? undefined}
      to={to}
      className={`block rounded-[var(--radius)] px-3 py-2.5 hover:bg-surface-2 ${flare ? "flare" : ""} ${
        mine && (f.home === mine || f.away === mine) ? "bg-highlight" : ""
      }`}
      aria-label={`${h?.name} ${showScore ? `${f.score![0]}, ${a?.name} ${f.score![1]}` : `against ${a?.name}`}. ${statusText(f)}. Open the match.`}
    >
      {compact ? (
        <>
          {[h, a].map((t, i) => (
            <div key={i} className="flex items-center justify-between gap-2 text-[15px]">
              <span className="flex min-w-0 items-center gap-2">
                {t && <Chip color={t.color} size={10} />}
                <span className={`truncate ${t && t.id === mine ? "font-bold" : "font-medium"}`}>{t?.name}</span>
              </span>
              <span className="score text-[22px]">{showScore ? f.score![i] : ""}</span>
            </div>
          ))}
          <div className="mt-0.5 flex items-center gap-1.5 text-[12px] text-ink-soft">
            {live && <span className="live-dot inline-block h-1.5 w-1.5 rounded-full bg-live" aria-hidden />}
            <span className={live ? "font-semibold text-live" : ""}>{statusText(f, timeOnly)}</span>
          </div>
        </>
      ) : (
        <>
          <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 text-[15px]">
            {side(h)}
            <span className="score min-w-[3.2rem] text-center text-[22px]">
              {showScore ? (
                `${f.score![0]}–${f.score![1]}`
              ) : (
                <span className="text-[14px] font-medium text-ink-soft" style={{ fontStretch: "100%" }}>
                  {timeOnly ? timeOf(f.utc) : "v"}
                </span>
              )}
            </span>
            {side(a, true)}
          </div>
          <div className="mt-1 flex items-center justify-center gap-1.5 text-[12px] text-ink-soft">
            {live && <span className="live-dot inline-block h-1.5 w-1.5 rounded-full bg-live" aria-hidden />}
            <span className={live ? "font-semibold text-live" : ""}>
              {timeOnly && f.status === "SCHEDULED" ? "" : statusText(f, timeOnly)}
            </span>
          </div>
        </>
      )}
      {f.probs && f.status !== "FINISHED" && (
        <ChanceBar probs={f.probs} home={h} away={a} className="mt-1.5" />
      )}
    </Link>
  );
}
