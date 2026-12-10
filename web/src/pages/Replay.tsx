import { useEffect, useMemo } from "react";
import { Link, Navigate, useParams, useSearchParams } from "react-router";
import { useReplay, useReplays } from "../api/client";
import type { Quake, Team } from "../api/types";
import { ChaosLayout, type MatchView } from "../chaos/ChaosLayout";
import { ErrorState, Loading } from "../components/PageState";
import { Seismo, SeismoAxis } from "../components/Seismo";
import { clockLabel, magnitude, shortDate } from "../lib/format";
import { useMyTeam } from "../lib/prefs";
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
  const [myCode] = useMyTeam("ucl");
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
    clock: clockLabel(p.t, b.half_time),
    probs: frame.match_odds[String(m.id)] ?? null,
    utc: m.utc ?? b.kickoff_utc,
  }));
  const mine = b.teams.find((t) => t.code === myCode)?.id ?? null;
  const biggest = [...b.quakes].sort((a, c) => c.magnitude - a.magnitude)[0];

  const header = (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="min-w-0 max-w-3xl">
        <p className="inline-flex items-center gap-2 text-[14px] text-ink-soft">
          <span className="rounded-full border border-gold px-2 py-px text-[12px] font-semibold text-gold">Replay</span>
          Played {shortDate(b.kickoff_utc)}. Not live.
        </p>
        <h1 className="display mt-1.5 text-[32px] md:text-[44px]">
          The {b.season} final matchday, goal by goal
        </h1>
        <p className="mt-2 text-[16px] text-ink-soft">
          {b.matches.length} matches kicked off at once with 36 clubs' places on the line. Press Play to watch the night
          at speed, or jump from goal to goal. The biggest quake was {biggest.scorer}'s {biggest.label} for{" "}
          {teams.get(biggest.team)?.name} (magnitude {magnitude(biggest.magnitude)}).
        </p>
        {others.length > 0 && (
          <p className="mt-2 text-[14px] text-ink-soft">
            Also replayed:{" "}
            {others.map((r, i) => (
              <span key={r.id}>
                {i > 0 && ", "}
                <Link className="link" to={`/replay/${r.id}`}>
                  the {r.season} final matchday
                </Link>
              </span>
            ))}
          </p>
        )}
      </div>
      <div className="hidden text-right lg:block" aria-live="off">
        <div className="score text-[72px] leading-none">{ended ? "FT" : clockLabel(p.t, b.half_time)}</div>
        <div className="text-[13px] text-ink-soft">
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
          className="btn btn-primary min-w-[6.5rem]"
          aria-label={p.playing ? "Pause replay" : "Play replay"}
        >
          {p.playing ? "Pause" : p.t >= b.duration ? "Play again" : p.t > 0 ? "Resume" : "Play"}
        </button>
        <button onClick={p.prevGoal} className="btn btn-quiet">
          Previous goal
        </button>
        <button onClick={p.nextGoal} className="btn btn-quiet">
          Next goal
        </button>
        <label className="ml-auto inline-flex items-center gap-2 text-[14px] text-ink-soft">
          Speed
          <select
            value={p.speed}
            onChange={(e) => p.setSpeed(Number(e.target.value) as Speed)}
            className="rounded-md border border-line-strong bg-surface px-2 py-1.5 text-[15px] text-ink"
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
        <span className="score w-[3.6rem] text-[28px]" aria-live="off">
          {ended ? "FT" : clockLabel(p.t, b.half_time)}
        </span>
        <button
          onClick={p.toggle}
          className="btn btn-primary"
          aria-label={p.playing ? "Pause replay" : "Play replay"}
        >
          {p.playing ? "Pause" : "Play"}
        </button>
        <button onClick={p.nextGoal} className="btn btn-quiet">
          Next goal
        </button>
        <select
          aria-label="Replay speed"
          value={p.speed}
          onChange={(e) => p.setSpeed(Number(e.target.value) as Speed)}
          className="ml-auto rounded-md border border-line-strong bg-surface px-2 py-2 text-[15px] text-ink"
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
      matchHref={(mid) => `/replay/${b.id}/match/${mid}?t=${Math.round(p.t * 10) / 10}`}
      mine={mine}
      rows={rows}
      teams={teams}
      tiers={b.tiers}
      quakes={sofar}
      latest={latest}
      fixtures={fixtures}
      emptyFeed={
        <p className="note">
          Press Play or Next goal. Every goal lands here with the clubs whose chances it moved.{" "}
          <Link to="/how-it-works" className="link">
            How the chances are worked out
          </Link>
          .
        </p>
      }
    />
  );
}

