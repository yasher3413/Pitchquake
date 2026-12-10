import { useEffect, useMemo } from "react";
import { Link, Navigate, useParams, useSearchParams } from "react-router";
import { useReplay, useReplays } from "../api/client";
import type { Quake, Team } from "../api/types";
import { ChaosLayout } from "../chaos/ChaosLayout";
import type { MatchView } from "../components/MatchTile";
import { ErrorState, Loading } from "../components/PageState";
import { Seismo, SeismoAxis } from "../components/Seismo";
import { clockLabel, magnitude, shortDate } from "../lib/format";
import { usePageTitle } from "../lib/usePageTitle";
import { SPEEDS, usePlayer, type Speed } from "../replay/usePlayer";

/** /replay: the newest replay. */
export function ReplayIndex() {
  const list = useReplays();
  if (list.isPending) return <Loading label="Loading replays" />;
  if (list.isError) return <ErrorState error={list.error} retry={() => list.refetch()} />;
  const first = list.data?.[0];
  return first ? <Navigate to={`/replay/${first.id}`} replace /> : <ErrorState error={new Error("No replays are available.")} />;
}

/** How long a goal's swings stay on screen, in match minutes. */
const FRESH_MINUTES = 3;

export function ReplayPage() {
  const { id = "" } = useParams();
  // A new replay is a fresh player (clock, speed, play state).
  return <ReplayView key={id} id={id} />;
}

function ReplayView({ id }: { id: string }) {
  const [params] = useSearchParams();
  const startAt = Number(params.get("t") ?? 0) || 0;
  const q = useReplay(id);
  const others = useReplays().data?.filter((r) => r.id !== id) ?? [];
  const b = q.data;
  const p = usePlayer(b, startAt);
  usePageTitle(b ? `${b.title} replay` : "Replay");

  // Space toggles play, N jumps to the next goal (when not typing or on a control).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.closest("input, select, textarea, button, [role=slider]")) return;
      if (e.key === " ") {
        e.preventDefault();
        p.toggle();
      } else if (e.key.toLowerCase() === "n") p.nextGoal();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [p]);

  const teams = useMemo(() => new Map<number, Team>(b?.teams.map((t) => [t.id, t]) ?? []), [b]);
  const fixtures = useMemo(
    () => new Map(b?.matches.map((m) => [m.id, { home: m.home, away: m.away }]) ?? []),
    [b],
  );

  if (q.isPending) return <Loading label="Loading the replay (61 goals, simulated)" />;
  if (q.isError || !b || !p.frame) return <ErrorState error={q.error} retry={() => q.refetch()} />;

  const frame = p.frame;
  const ended = frame.kind === "ft";
  const sofar: Quake[] = b.quakes.filter((x) => x.t <= p.t).reverse();
  const latest = sofar[0] && p.t - sofar[0].t < FRESH_MINUTES ? sofar[0] : null;
  const rows = frame.table.map((r) => ({ ...r, odds: frame.odds[String(r.team)] }));
  const matches: MatchView[] = b.matches.map((m) => ({
    id: m.id,
    home: m.home,
    away: m.away,
    score: frame.scores[String(m.id)] ?? [0, 0],
    status: ended ? "FINISHED" : p.t <= 0 ? "SCHEDULED" : "LIVE",
    clock: frame.kind === "kickoff" && p.t <= 0 ? "Kickoff" : clockLabel(p.t, b.half_time),
    probs: frame.match_odds[String(m.id)] ?? null,
    kickoff: "21:00",
  }));
  const biggest = [...b.quakes].sort((a, c) => c.magnitude - a.magnitude)[0];

  const header = (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        <h1 className="display text-[38px] md:text-[52px]">{b.title}</h1>
        <p className="mt-2 inline-flex items-center gap-2 text-[14px] text-amber">
          <span className="rounded-[3px] border border-amber/60 px-1.5 py-px text-[12px] font-semibold">Replay</span>
          Recorded {shortDate(b.kickoff_utc)}, not live
        </p>
        <p className="mt-1 max-w-2xl text-ink-soft">
          {b.subtitle}. Every goal re-simulates the whole league phase {b.sims.toLocaleString()} times.
          The biggest quake was {biggest.scorer}'s {biggest.label} for {teams.get(biggest.team)?.name} (magnitude{" "}
          {magnitude(biggest.magnitude)}).
        </p>
        {others.length > 0 && (
          <p className="mt-2 text-[13px] text-ink-soft">
            Also replayed:{" "}
            {others.map((r, i) => (
              <span key={r.id}>
                {i > 0 && ", "}
                <Link className="text-ink underline hover:text-amber" to={`/replay/${r.id}`}>
                  {r.title}
                </Link>
              </span>
            ))}
          </p>
        )}
      </div>
      <div className="hidden text-right lg:block" aria-live="off">
        <div className="display text-[56px] leading-none text-amber md:text-[72px]">{ended ? "FT" : clockLabel(p.t, b.half_time)}</div>
        <div className="text-[12px] text-ink-soft">
          {sofar.length} of {b.quakes.length} goals
        </div>
      </div>
    </div>
  );

  const transport = (
    <div className="flex flex-col gap-2">
      <div>
        <Seismo quakes={b.quakes} teams={teams} t={p.t} duration={b.duration} halfTime={b.half_time} onSeek={p.setT} />
        <SeismoAxis duration={b.duration} halfTime={b.half_time} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={p.toggle}
          className="min-w-[6.5rem] rounded-[var(--radius)] bg-amber px-4 py-2 text-[14px] font-semibold text-night hover:brightness-110"
          aria-label={p.playing ? "Pause replay" : "Play replay"}
        >
          {p.playing ? "Pause" : p.t >= b.duration ? "Play again" : p.t > 0 ? "Resume" : "Play"}
        </button>
        <button onClick={p.prevGoal} className="rounded-[var(--radius)] border border-chalk-bright px-3 py-2 text-[14px] hover:border-ink-soft">
          Previous goal
        </button>
        <button onClick={p.nextGoal} className="rounded-[var(--radius)] border border-chalk-bright px-3 py-2 text-[14px] hover:border-ink-soft">
          Next goal
        </button>
        <label className="ml-auto inline-flex items-center gap-2 text-[13px] text-ink-soft">
          Speed
          <select
            value={p.speed}
            onChange={(e) => p.setSpeed(Number(e.target.value) as Speed)}
            className="rounded-[var(--radius)] border border-chalk-bright bg-night px-2 py-1.5 text-[14px] text-ink"
          >
            {SPEEDS.map((s) => (
              <option key={s} value={s}>
                {s}x
              </option>
            ))}
          </select>
        </label>
      </div>
    </div>
  );

  const dock = (
    <div>
      <Seismo quakes={b.quakes} teams={teams} t={p.t} duration={b.duration} halfTime={b.half_time} onSeek={p.setT} height={34} />
      <div className="mt-1.5 flex items-center gap-2">
        <span className="display w-[3.4rem] text-[26px] text-amber" aria-live="off">
          {ended ? "FT" : clockLabel(p.t, b.half_time)}
        </span>
        <button
          onClick={p.toggle}
          className="rounded-[var(--radius)] bg-amber px-3.5 py-2 text-[14px] font-semibold text-night"
          aria-label={p.playing ? "Pause replay" : "Play replay"}
        >
          {p.playing ? "Pause" : "Play"}
        </button>
        <button onClick={p.nextGoal} className="rounded-[var(--radius)] border border-chalk-bright px-3 py-2 text-[14px]">
          Next goal
        </button>
        <select
          aria-label="Replay speed"
          value={p.speed}
          onChange={(e) => p.setSpeed(Number(e.target.value) as Speed)}
          className="ml-auto rounded-[var(--radius)] border border-chalk-bright bg-night px-2 py-2 text-[14px] text-ink"
        >
          {SPEEDS.map((sp) => (
            <option key={sp} value={sp}>
              {sp}x
            </option>
          ))}
        </select>
      </div>
    </div>
  );

  return (
    <ChaosLayout
      header={header}
      transport={transport}
      dock={dock}
      matches={matches}
      rows={rows}
      teams={teams}
      tiers={b.tiers}
      quakes={sofar}
      latest={latest}
      fixtures={fixtures}
      emptyFeed={
        <p className="text-[14px] text-ink-soft">
          Press Play (or Next goal) and every goal lands here with the odds it moved across all 36 teams.{" "}
          <Link to="/how-it-works" className="underline">
            How the odds work
          </Link>
          .
        </p>
      }
    />
  );
}

