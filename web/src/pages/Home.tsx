import { Link } from "react-router";
import { useLiveQuakes, useOverview, useReplays } from "../api/client";
import type { Overview } from "../api/types";
import { FixtureCard } from "../components/FixtureCard";
import { LeagueTable } from "../components/LeagueTable";
import { TierKey } from "../components/OddsBar";
import { ErrorState, Loading } from "../components/PageState";
import { QuakeLine } from "../components/QuakeLine";
import { kickoff, shortDate } from "../lib/format";
import { teamMap } from "../lib/teams";
import { usePageTitle } from "../lib/usePageTitle";

function headline(d: Overview): string {
  if (d.complete) return "The league phase is over";
  if (d.any_live) return `Matchday ${d.matchday} is on`;
  const here = d.fixtures.filter((f) => f.matchday === d.matchday);
  const done = here.filter((f) => f.status === "FINISHED").length;
  if (done === 0) return `Before matchday ${d.matchday} of ${d.matchdays_total}`;
  if (done < here.length) return `Matchday ${d.matchday} of ${d.matchdays_total}, part played`;
  return `After matchday ${d.matchday} of ${d.matchdays_total}`;
}

export function Home() {
  usePageTitle("");
  const ov = useOverview();
  const live = useLiveQuakes(Boolean(ov.data?.any_live));
  const replays = useReplays();
  if (ov.isPending) return <Loading label="Simulating the league phase" />;
  if (ov.isError) return <ErrorState error={ov.error} retry={() => ov.refetch()} />;
  const d = ov.data;
  const teams = teamMap(d.teams);
  const fixtures = new Map<number, { home: number; away: number }>();
  for (const f of d.fixtures) fixtures.set(f.id, { home: f.home, away: f.away });
  const quakes = (live.data?.quakes ?? []).slice(0, 6);
  const leader = d.table[0];
  const updated = d.updated_at ? new Date(d.updated_at).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }) : null;
  const replay = replays.data?.[0];

  return (
    <div className="mx-auto max-w-7xl px-4 pt-6 md:px-6 md:pt-10">
      <div className="grid gap-x-10 gap-y-2 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div>
          <p className="text-[13px] text-ink-soft">
            {d.league.name}, league phase {d.league.season}
          </p>
          <h1 className="display mt-1 text-[40px] md:text-[60px]">{headline(d)}</h1>
          <p className="max-w-2xl text-[15px] text-ink-soft">
            Thirty-six teams, one table. The top 8 go straight to the round of 16, 9 to 24 play off, 25 to 36 go home.
            Every goal re-runs the rest of the league phase {d.sims.toLocaleString()} times.
            {leader && teams.get(leader.team) ? ` ${teams.get(leader.team)!.name} lead on ${leader.points} points.` : ""}
          </p>
        </div>
        <div className="hidden lg:block" />
      </div>

      {(d.awaiting_results || d.stale) && (
        <p className="mt-4 max-w-3xl rounded-[var(--radius)] border border-chalk bg-turf px-3 py-2 text-[13px] text-ink-soft">
          {d.awaiting_results
            ? "Some results are not in the data feed yet. Until they are, those matches count as unplayed and are simulated like the rest."
            : "The data feed is not answering, so this is the last good update."}
        </p>
      )}

      <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1fr)_380px]">
        <section aria-labelledby="table-h" className="min-w-0">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="table-h" className="display text-[28px]">
              The table, and where it ends up
            </h2>
            <span className="text-[12px] text-ink-soft">
              {updated ? `Updated ${updated}` : ""}
              {d.any_live && <span className="ml-2 text-down">Live</span>}
            </span>
          </div>
          <div className="-mx-2 overflow-x-auto sm:mx-0">
            <div className="hidden min-w-[640px] sm:block">
              <LeagueTable rows={d.table} teams={teams} tiers={d.tiers} />
            </div>
            <div className="sm:hidden">
              <LeagueTable rows={d.table} teams={teams} tiers={d.tiers} compact />
            </div>
          </div>
          <TierKey tiers={d.tiers} className="mt-4" />
          <p className="mt-2 text-[12px] text-ink-soft">
            Order and ties follow UEFA's rules for a league phase in progress (points, goal difference, goals, away
            goals, wins, away wins, then alphabetical). Odds use the full end-of-phase rules.{" "}
            <Link to="/how-it-works#tiebreakers" className="underline">
              The rules
            </Link>
          </p>
        </section>

        <aside className="min-w-0 space-y-10" aria-label="This matchday">
          <section aria-labelledby="md-h">
            <div className="flex items-baseline justify-between">
              <h2 id="md-h" className="display text-[26px]">
                Matchday {d.matchday}
              </h2>
              <Link to="/matchday" className="text-[13px] text-amber hover:underline">
                Matchday view
              </Link>
            </div>
            {d.next_kickoff && !d.any_live && (
              <p className="text-[12px] text-ink-soft">Next kickoff {kickoff(d.next_kickoff)}</p>
            )}
            <div className="mt-1 divide-y divide-chalk">
              {d.fixtures.map((f) => (
                <FixtureCard key={f.id} f={f} teams={teams} tiers={d.tiers} />
              ))}
            </div>
          </section>

          <section aria-labelledby="quakes-h">
            <h2 id="quakes-h" className="display text-[26px]">
              Latest quakes
            </h2>
            {quakes.length > 0 ? (
              <ol className="mt-1 divide-y divide-chalk">
                {quakes.map((q) => (
                  <li key={q.id}>
                    <QuakeLine q={q} teams={teams} tiers={d.tiers} fixture={fixtures.get(q.fixture)} />
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-1 text-[14px] text-ink-soft">
                Goals become quakes here as they happen: each one with how far it moved every team's odds.
              </p>
            )}
          </section>

          {replay && (
            <section aria-labelledby="replay-h" className="rounded-[var(--radius)] border border-chalk bg-turf p-4">
              <h2 id="replay-h" className="display text-[24px]">
                Relive the last finale
              </h2>
              <p className="mt-1 text-[14px] text-ink-soft">
                {replay.title}: {replay.matches} matches at once, {replay.goals} goals, replayed on a timeline at any speed. Recorded{" "}
                {shortDate(replay.kickoff_utc)}.
              </p>
              <Link
                to={`/replay/${replay.id}`}
                className="mt-3 inline-block rounded-[var(--radius)] bg-amber px-4 py-2 text-[14px] font-semibold text-night hover:brightness-110"
              >
                Watch the replay
              </Link>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
