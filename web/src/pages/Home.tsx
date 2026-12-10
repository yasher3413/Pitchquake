import { Link } from "react-router";
import { useLiveQuakes, useOverview, useReplays } from "../api/client";
import type { Overview } from "../api/types";
import { ClubPanel, ClubPicker } from "../components/ClubPanel";
import { LeagueTable } from "../components/LeagueTable";
import { MatchRow } from "../components/MatchRow";
import { TierKey } from "../components/OddsBar";
import { ErrorState, Loading } from "../components/PageState";
import { QuakeLine } from "../components/QuakeLine";
import { dayOf, kickoff, shortDate } from "../lib/format";
import { useLeague } from "../lib/league";
import { useMyTeam } from "../lib/prefs";
import { teamMap } from "../lib/teams";
import { useMedia } from "../lib/useMedia";
import { usePageTitle } from "../lib/usePageTitle";

/** Where the competition stands, in a sentence. */
export function standing(d: Overview, round = "matchday"): string {
  if (d.complete) return `The league phase is over.`;
  if (d.any_live) return `${cap(round)} ${d.matchday} is on now.`;
  const done = d.fixtures.filter((f) => f.status === "FINISHED").length;
  const next = d.next_kickoff ? ` Next kickoff ${kickoff(d.next_kickoff)}.` : "";
  if (done === 0) return `${d.matchdays_played} of ${d.matchdays_total} ${round}s played.${next}`;
  if (done < d.fixtures.length) return `${cap(round)} ${d.matchday} is part played.${next}`;
  return `${d.matchday} of ${d.matchdays_total} ${round}s played.${next}`;
}

function cap(s: string) {
  return s[0].toUpperCase() + s.slice(1);
}

export function Home() {
  usePageTitle("");
  const league = useLeague();
  const ov = useOverview();
  const roomy = useMedia("(min-width: 700px)", true);
  const live = useLiveQuakes(Boolean(ov.data?.any_live));
  const replays = useReplays();
  const [myCode, setMyCode] = useMyTeam("ucl");
  if (ov.isPending) return <Loading label="Simulating the league phase" />;
  if (ov.isError) return <ErrorState error={ov.error} retry={() => ov.refetch()} />;
  const d = ov.data;
  const teams = teamMap(d.teams);
  const mine = d.teams.find((t) => t.code === myCode) ?? null;
  const fixtures = new Map<number, { home: number; away: number }>();
  for (const f of d.fixtures) fixtures.set(f.id, { home: f.home, away: f.away });
  const quakes = (live.data?.quakes ?? []).slice(0, 5);
  const updated = d.updated_at
    ? new Date(d.updated_at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    : null;
  const replay = replays.data?.[0];
  const byDay = new Map<string, typeof d.fixtures>();
  for (const f of d.fixtures) byDay.set(dayOf(f.utc), [...(byDay.get(dayOf(f.utc)) ?? []), f]);

  return (
    <div className="mx-auto max-w-7xl px-4 pt-6 md:px-6 md:pt-9">
      <header className="max-w-3xl">
        <h1 className="display text-[34px] md:text-[46px]">
          {d.league.name} {d.league.season}
        </h1>
        <p className="mt-1.5 text-[16px] text-ink-soft">
          {standing(d)}
          {!mine &&
            ` The top 8 go straight to the round of 16, 9th to 24th go into a knockout play-off, and 25th to 36th are out. After every goal, Pitchquake plays out the rest of the league phase ${d.sims.toLocaleString("en-GB")} times to work out each club's chances.`}
        </p>
      </header>

      {(d.awaiting_results || d.stale) && (
        <p role="note" className="mt-4 max-w-3xl rounded-md border border-line-strong bg-surface-2 px-3.5 py-2.5 text-[14px]">
          {d.awaiting_results
            ? "Some results have not reached the data feed yet. Until they do, those matches count as unplayed and are simulated like the rest."
            : "The data feed is not answering right now, so this is the last good update."}
        </p>
      )}

      <div className="mt-6">
        {mine ? (
          <ClubPanel code={mine.code} onChange={() => setMyCode(null)} />
        ) : myCode === null ? (
          <ClubPicker teams={d.teams} onPick={setMyCode} onSkip={() => setMyCode("none")} competition="Champions League" />
        ) : (
          <p className="text-[14px] text-ink-soft">
            Follow a club to see its chances first.{" "}
            <button className="link" onClick={() => setMyCode(null)}>
              Pick a club
            </button>
          </p>
        )}
      </div>

      <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1fr)_400px]">
        <section aria-labelledby="table-h" className="min-w-0">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="table-h" className="display text-[28px]">
              The table, and each club's chances
            </h2>
            <span className="text-[13px] text-ink-soft">
              {d.any_live && <span className="mr-2 font-semibold text-live">Live</span>}
              {updated ? `Updated ${updated}` : ""}
            </span>
          </div>
          <details className="group mt-2 max-w-[68ch] text-[14px]">
            <summary className="cursor-pointer text-accent underline decoration-accent/40 underline-offset-[3px] hover:decoration-accent">
              How to read this table
            </summary>
            <div className="mt-2 space-y-1.5 text-ink-soft">
              <p>
                All 36 clubs play 8 matches in one table. The top 8 go straight to the round of 16, 9th to 24th go into a
                knockout play-off, and 25th to 36th are out. After every goal, Pitchquake plays out the rest of the league
                phase {d.sims.toLocaleString("en-GB")} times; a club's chance of an outcome is the share of those
                simulations where it happens.
              </p>
              <p>
                Each row is a club in today's order. The percentages are its chances of where it ends up after all 8
                matchdays: in the top 8, in 9th to 24th, or out.
              </p>
              <p>
                The bar shows the same chances at a glance: green for the top 8, gold for the play-off places, grey for
                out. The dark lines across the table mark 8th and 24th place.
              </p>
              <p>
                When a goal goes in, the swings it caused appear beside the clubs it moved. Blue is good news for that
                club, red is bad.
              </p>
            </div>
          </details>
          <div className="-mx-2 mt-4 sm:mx-0">
            <LeagueTable rows={d.table} teams={teams} tiers={d.tiers} compact={!roomy} mine={mine?.id} />
          </div>
          <TierKey tiers={d.tiers} className="mt-4" />
          <p className="note mt-2">
            Order and ties follow UEFA's rules for a league phase in progress: points, goal difference, goals, away goals,
            wins, away wins, then alphabetical. The chances use the full end-of-phase rules.{" "}
            <Link to="/how-it-works#tiebreakers" className="link">
              The rules
            </Link>
          </p>
        </section>

        <aside className="min-w-0 space-y-10" aria-label="This matchday">
          <section aria-labelledby="md-h">
            <div className="flex items-baseline justify-between gap-2">
              <h2 id="md-h" className="display text-[26px]">
                Matchday {d.matchday}
              </h2>
              <Link to="/matchday" className="link text-[14px]">
                {d.any_live ? "Follow it live" : "All matches"}
              </Link>
            </div>
            <p className="note mt-0.5">Tap a match for its pitch, its chances, and what it decides.</p>
            {[...byDay.entries()].map(([day, fs]) => (
              <div key={day} className="mt-3">
                <h3 className="px-3 text-[13px] font-semibold text-ink-soft">{day}</h3>
                <div className="mt-1 divide-y divide-line">
                  {fs.map((f) => (
                    <MatchRow key={f.id} f={f} teams={teams} to={`${league.base}/match/${f.id}`} mine={mine?.id} timeOnly />
                  ))}
                </div>
              </div>
            ))}
          </section>

          <section aria-labelledby="quakes-h">
            <h2 id="quakes-h" className="display text-[26px]">
              Latest quakes
            </h2>
            {quakes.length > 0 ? (
              <ol className="mt-1 divide-y divide-line">
                {quakes.map((q) => (
                  <li key={q.id}>
                    <QuakeLine q={q} teams={teams} tiers={d.tiers} fixture={fixtures.get(q.fixture)} />
                  </li>
                ))}
              </ol>
            ) : (
              <p className="note mt-1">
                A quake is one goal and how far it moved every club's chances. They land here as goals go in.
              </p>
            )}
          </section>

          {replay && (
            <section aria-labelledby="replay-h" className="card p-5">
              <h2 id="replay-h" className="display text-[23px]">
                See a final matchday unfold
              </h2>
              <p className="mt-1.5 text-[15px] text-ink-soft">
                {shortDate(replay.kickoff_utc)}: {replay.matches} matches kicked off at once and {replay.goals} goals went
                in. Replay the night goal by goal and watch the table shake.
              </p>
              <Link to={`/replay/${replay.id}`} className="btn btn-primary mt-4">
                Watch the replay
              </Link>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
