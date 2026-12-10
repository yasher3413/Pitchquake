import { useMemo } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { useReplay } from "../api/client";
import type { Team } from "../api/types";
import { GoalRipples } from "../components/GoalRipples";
import { ErrorState, Loading } from "../components/PageState";
import { Pitch } from "../components/Pitch";
import { Shirt } from "../components/TeamChip";
import { WinChart } from "../components/WinChart";
import { clockLabel, shortDate } from "../lib/format";
import { useMedia } from "../lib/useMedia";
import { usePageTitle } from "../lib/usePageTitle";

/** One match of a replayed matchday: its goals on the pitch, how its win,
 * draw, and loss chances moved, and what every goal did to the table. */
export function ReplayMatchPage() {
  const { id = "", mid = "" } = useParams();
  const [params] = useSearchParams();
  const back = Number(params.get("t") ?? NaN);
  const q = useReplay(id);
  const wide = useMedia("(min-width: 700px)", true);
  const b = q.data;
  const match = b?.matches.find((m) => String(m.id) === mid);
  const teams = useMemo(() => new Map<number, Team>(b?.teams.map((t) => [t.id, t]) ?? []), [b]);
  const h = match ? teams.get(match.home) : undefined;
  const a = match ? teams.get(match.away) : undefined;
  usePageTitle(h && a ? `${h.name} v ${a.name}, replay` : "Replay match");

  if (q.isPending) return <Loading label="Loading the match" />;
  if (q.isError || !b) return <ErrorState error={q.error} retry={() => q.refetch()} />;
  if (!match) return <ErrorState error={new Error("That match is not part of this replay.")} />;

  const goals = b.quakes.filter((x) => x.fixture === match.id).sort((x, y) => x.t - y.t);
  const points = b.frames
    .filter((fr) => fr.match_odds[String(match.id)])
    .map((fr) => ({ t: fr.t, p: fr.match_odds[String(match.id)] }));
  const replayLink = `/replay/${b.id}${Number.isFinite(back) ? `?t=${back}` : ""}`;
  const biggest = [...goals].sort((x, y) => y.magnitude - x.magnitude)[0];

  return (
    <div className="mx-auto max-w-6xl px-4 pt-6 md:px-6 md:pt-10">
      <p className="text-[14px] text-ink-soft">
        <Link className="link" to={replayLink}>
          {Number.isFinite(back) ? `Back to the replay at ${clockLabel(back, b.half_time)}` : `${b.title} replay`}
        </Link>
      </p>
      <h1 className="display mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[34px] md:text-[48px]">
        <span className="inline-flex items-center gap-2.5">
          {h && <Shirt color={h.color} size={wide ? 44 : 34} />}
          {h?.name}
        </span>
        <span className="text-ink-soft" style={{ fontWeight: 500 }}>
          {match.final[0]}–{match.final[1]}
        </span>
        <span className="inline-flex items-center gap-2.5">
          {a && <Shirt color={a.color} size={wide ? 44 : 34} />}
          {a?.name}
        </span>
      </h1>
      <p className="mt-2 inline-flex flex-wrap items-center gap-2 text-[14px] text-ink-soft">
        <span className="rounded-full border border-gold px-2 py-px text-[12px] font-semibold text-gold">Replay</span>
        Played {shortDate(b.kickoff_utc)}, {b.season} league phase. Half time {match.half_time[0]}–{match.half_time[1]}.
        {match.uefa_report && (
          <>
            {" "}
            <a className="link" href={match.uefa_report}>
              UEFA match report
            </a>
          </>
        )}
      </p>

      <div className="mt-6 grid items-start gap-8 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
        <div>
          <Pitch
            home={h}
            away={a}
            score={match.final}
            status="Full time"
            upright={!wide}
            goals={goals.map((g) => ({
              id: g.id,
              team: g.team,
              label: g.label,
              scorer: g.scorer,
              ownGoal: g.own_goal,
              penalty: g.penalty,
            }))}
          />
          <p className="note mt-2">Each ball is a goal, in the net it went into. Where the shot was taken from is not recorded.</p>
        </div>
        <aside className="space-y-4">
          <section aria-labelledby="wc-h" className="card p-4">
            <h2 id="wc-h" className="display text-[22px]">
              Win chances during the match
            </h2>
            <p className="note mt-1">Top band: {h?.name} win. Middle: a draw. Bottom: {a?.name} win.</p>
            <div className="mt-3">
              <WinChart
                points={points}
                goals={goals.map((g) => ({ t: g.t, label: g.label, team: g.team }))}
                home={h}
                away={a}
                duration={b.duration}
                halfTime={b.half_time}
              />
            </div>
          </section>
          {biggest && (
            <p className="text-[15px]">
              The biggest goal here was {biggest.scorer ?? "a goal"}'s {biggest.label} for {teams.get(biggest.team)?.name}, a
              magnitude{" "}
              <Link className="link font-semibold" to={`/quake/${biggest.id}`}>
                {biggest.magnitude.toFixed(1)} quake
              </Link>
              .
            </p>
          )}
        </aside>
      </div>

      <section aria-labelledby="ripple-h" className="mt-12 max-w-4xl">
        <h2 id="ripple-h" className="display text-[28px]">
          Every goal's ripple
        </h2>
        <p className="note mt-1">
          How far each goal moved each club's chances, in percentage points, at the moment it went in. Blue is good news,
          red is bad.
        </p>
        {goals.length > 0 ? (
          <GoalRipples quakes={goals} teams={teams} tiers={b.tiers} match={match} />
        ) : (
          <p className="note mt-3">A goalless draw: nothing moved from this match.</p>
        )}
      </section>
    </div>
  );
}
