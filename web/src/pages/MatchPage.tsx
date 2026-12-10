import { Link, useParams } from "react-router";
import { useLiveQuakes, useMatch, useOverview } from "../api/client";
import type { Team } from "../api/types";
import { GoalRipples } from "../components/GoalRipples";
import { ChanceBar, statusText } from "../components/MatchRow";
import { ErrorState, Loading } from "../components/PageState";
import { Pitch, type PitchGoal } from "../components/Pitch";
import { Stakes } from "../components/Stakes";
import { Shirt } from "../components/TeamChip";
import { kickoff } from "../lib/format";
import { useLeague } from "../lib/league";
import { useMyTeam } from "../lib/prefs";
import { teamMap } from "../lib/teams";
import { useMedia } from "../lib/useMedia";
import { usePageTitle } from "../lib/usePageTitle";

/** One match of the current season: the pitch with its goals, the win, draw,
 * and loss chances, and what each result would do to every club. */
export function MatchPage() {
  const { id = "" } = useParams();
  const league = useLeague();
  const ov = useOverview(league.key);
  const m = useMatch(id, league.key, Boolean(ov.data?.any_live));
  const quakes = useLiveQuakes(Boolean(ov.data?.any_live), league.key);
  const [myCode] = useMyTeam(league.key);
  const wide = useMedia("(min-width: 700px)", true);
  const teams = teamMap(ov.data?.teams);
  const h = m.data ? teams.get(m.data.home) : undefined;
  const a = m.data ? teams.get(m.data.away) : undefined;
  usePageTitle(h && a ? `${h.name} v ${a.name}` : "Match");

  if (m.isPending || ov.isPending) return <Loading label="Loading the match" />;
  if (m.isError) return <ErrorState error={m.error} retry={() => m.refetch()} />;
  if (ov.isError) return <ErrorState error={ov.error} retry={() => ov.refetch()} />;
  const f = m.data;
  const d = ov.data;
  const mine = d.teams.find((t) => t.code === myCode)?.id ?? null;
  const goals = (quakes.data?.quakes ?? []).filter((q) => q.fixture === f.id).sort((x, y) => x.t - y.t);
  const pitchGoals: PitchGoal[] = goals.map((q) => ({
    id: q.id,
    team: q.team,
    label: q.minute_known === false ? "" : `~${q.label}`,
    scorer: q.scorer,
    ownGoal: q.own_goal,
    penalty: q.penalty,
  }));
  const score = f.score && f.status !== "SCHEDULED" && f.status !== "PENDING" ? f.score : null;
  const known = [goals.filter((q) => q.team === f.home).length, goals.filter((q) => q.team === f.away).length];
  const unlabeled: [number, number] = score ? [Math.max(0, score[0] - known[0]), Math.max(0, score[1] - known[1])] : [0, 0];
  const pitchStatus =
    f.status === "SCHEDULED" ? kickoff(f.utc) : f.status === "PENDING" ? "Awaiting result" : statusText(f);
  const hasGiven = Object.keys(f.given ?? {}).length > 0;
  const live = f.status === "LIVE";

  return (
    <div className="mx-auto max-w-6xl px-4 pt-6 md:px-6 md:pt-10">
      <h1 className="display flex flex-wrap items-center gap-x-3 gap-y-1 text-[34px] md:text-[48px]">
        <span className="inline-flex items-center gap-2.5">
          {h && <Shirt color={h.color} size={wide ? 44 : 34} />}
          {h?.name}
        </span>
        <span className="text-ink-soft" style={{ fontWeight: 500 }}>
          {score ? `${score[0]}–${score[1]}` : "v"}
        </span>
        <span className="inline-flex items-center gap-2.5">
          {a && <Shirt color={a.color} size={wide ? 44 : 34} />}
          {a?.name}
        </span>
      </h1>
      <p className="mt-2 text-[15px] text-ink-soft">
        <Link className="link" to={league.base || "/"}>
          {d.league.name}
        </Link>
        , {league.key === "ucl" ? "matchday" : "round"} {f.matchday}. {kickoff(f.utc)}.
      </p>
      {live && (
        <p className="mt-2 inline-flex items-center gap-2 font-semibold text-live">
          <span className="live-dot inline-block h-2 w-2 rounded-full bg-live" aria-hidden /> Live, {f.clock}
        </p>
      )}

      <div className="mt-6 grid items-start gap-8 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
        <div>
          <Pitch
            home={h}
            away={a}
            score={score}
            status={pitchStatus}
            goals={pitchGoals}
            upright={!wide}
            unlabeled={unlabeled}
            chances={f.status === "SCHEDULED" ? f.probs : null}
          />
          <p className="note mt-2">
            {goals.length > 0
              ? "Each ball is a goal, in the net it went into. Live minutes are estimated from the score feed, and the feed does not name scorers."
              : score && score[0] + score[1] > 0
                ? "Each ball is a goal, in the net it went into. This match was not followed live, so goal minutes and scorers are not known."
                : "Before kickoff: each club's chance of winning, from its rating and home advantage. Goals will appear in the nets as they go in."}
          </p>
        </div>
        <aside className="space-y-6">
          {f.probs && f.status !== "FINISHED" && (
            <section aria-labelledby="chance-h" className={`card p-4 ${f.status === "SCHEDULED" ? "hidden lg:block" : ""}`}>
              <h2 id="chance-h" className="display text-[22px]">
                {live ? "Chances from here" : "Chances before kickoff"}
              </h2>
              <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                {[
                  [`${h?.name} win`, f.probs[0]],
                  ["Draw", f.probs[1]],
                  [`${a?.name} win`, f.probs[2]],
                ].map(([l, v]) => (
                  <div key={l as string}>
                    <div className="score text-[34px]">{Math.round((v as number) * 100)}%</div>
                    <div className="text-[13px] leading-tight text-ink-soft">{l as string}</div>
                  </div>
                ))}
              </div>
              <ChanceBar probs={f.probs} home={h} away={a} labels={false} className="mt-3" />
              <p className="note mt-3">From each club's rating and home advantage{live ? ", the score, and the minutes left" : ""}.</p>
            </section>
          )}
          {f.status === "FINISHED" && (
            <p className="card p-4 text-[15px]">
              Full time. {resultLine(h, a, f.score)} The table and everyone's chances already include this result.
            </p>
          )}
        </aside>
      </div>

      {hasGiven && (
        <section aria-labelledby="stakes-h" className="mt-12">
          <h2 id="stakes-h" className="display text-[28px]">
            What this match decides
          </h2>
          <p className="note mt-1">
            The clubs with the most riding on it, and their chance of each outcome after each result. The best result for
            a club is in blue, the worst in red.
          </p>
          <div className="mt-4">
            <Stakes given={f.given} teams={teams} tiers={d.tiers} home={h} away={a} mine={mine} />
          </div>
        </section>
      )}

      {goals.length > 0 && (
        <section aria-labelledby="ripple-h" className="mt-12 max-w-4xl">
          <h2 id="ripple-h" className="display text-[28px]">
            Every goal's ripple
          </h2>
          <p className="note mt-1">How far each goal moved each club's chances, in percentage points. Blue is good news, red is bad.</p>
          <GoalRipples quakes={goals} teams={teams} tiers={d.tiers} match={f} />
        </section>
      )}
    </div>
  );
}

function resultLine(h: Team | undefined, a: Team | undefined, score: [number, number] | null): string {
  if (!score) return "";
  if (score[0] === score[1]) return `${h?.name} and ${a?.name} drew ${score[0]}–${score[1]}.`;
  const [w, l, s] = score[0] > score[1] ? [h, a, score] : [a, h, [score[1], score[0]]];
  return `${w?.name} beat ${l?.name} ${s[0]}–${s[1]}.`;
}
