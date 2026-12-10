import { useLiveQuakes, useOverview } from "../api/client";
import { FixtureCard } from "../components/FixtureCard";
import { LeagueTable } from "../components/LeagueTable";
import { TierKey } from "../components/OddsBar";
import { ErrorState, Loading } from "../components/PageState";
import { QuakeLine } from "../components/QuakeLine";
import { kickoff } from "../lib/format";
import { useLeague } from "../lib/league";
import { teamMap } from "../lib/teams";
import { useMedia } from "../lib/useMedia";
import { usePageTitle } from "../lib/usePageTitle";

/** A domestic league on the same engine: the table with title, Europe and
 * relegation odds, this round's fixtures, and any quakes. */
export function LeagueHome() {
  const { key } = useLeague();
  const ov = useOverview(key);
  const live = useLiveQuakes(Boolean(ov.data?.any_live), key);
  const roomy = useMedia("(min-width: 640px)", true);
  usePageTitle(ov.data?.league.name ?? "");
  if (ov.isPending) return <Loading label="Simulating the season" />;
  if (ov.isError) return <ErrorState error={ov.error} retry={() => ov.refetch()} />;
  const d = ov.data;
  const teams = teamMap(d.teams);
  const fixtures = new Map(d.fixtures.map((f) => [f.id, { home: f.home, away: f.away }]));
  const quakes = (live.data?.quakes ?? []).slice(0, 6);
  const leader = d.table[0];
  const columns = d.columns ?? d.tiers;

  return (
    <div className="mx-auto max-w-7xl px-4 pt-6 md:px-6 md:pt-10">
      <h1 className="display text-[40px] md:text-[60px]">{d.league.name}</h1>
      <p className="max-w-2xl text-[15px] text-ink-soft">
        {d.league.season}, {d.matchdays_played} of {d.matchdays_total} rounds complete. The rest of the season is played out{" "}
        {d.sims.toLocaleString()} times with the league's tiebreakers.
        {leader && teams.get(leader.team) ? ` ${teams.get(leader.team)!.name} lead on ${leader.points} points.` : ""} An early
        build: the same engine as the Champions League pages, with the Premier League's rules.
      </p>
      {(d.awaiting_results || d.stale) && (
        <p className="mt-4 max-w-3xl rounded-[var(--radius)] border border-chalk bg-turf px-3 py-2 text-[13px] text-ink-soft">
          {d.awaiting_results
            ? "Some results are not in the data feed yet. Until they are, those matches count as unplayed and are simulated like the rest."
            : "The data feed is not answering, so this is the last good update."}
        </p>
      )}
      <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1fr)_380px]">
        <section aria-labelledby="t-h" className="min-w-0">
          <h2 id="t-h" className="display mb-3 text-[28px]">
            Title, Europe, and the drop
          </h2>
          <div className="-mx-2 sm:mx-0">
            <LeagueTable rows={d.table} teams={teams} tiers={d.tiers} columns={columns} compact={!roomy} />
          </div>
          <TierKey tiers={d.tiers} className="mt-4" />
          <p className="mt-2 text-[12px] text-ink-soft">
            Order follows the Premier League's rules during a season (points, goal difference, goals scored; clubs still
            level share a place). Odds use the end-of-season rules, adding head-to-head points, head-to-head away goals,
            and a play-off.
          </p>
        </section>
        <aside className="min-w-0 space-y-10" aria-label="This round">
          <section aria-labelledby="r-h">
            <h2 id="r-h" className="display text-[26px]">
              Round {d.matchday}
            </h2>
            {d.next_kickoff && !d.any_live && <p className="text-[12px] text-ink-soft">Next kickoff {kickoff(d.next_kickoff)}</p>}
            <div className="mt-1 divide-y divide-chalk">
              {d.fixtures.map((f) => (
                <FixtureCard key={f.id} f={f} teams={teams} tiers={d.tiers} />
              ))}
            </div>
          </section>
          {quakes.length > 0 && (
            <section aria-labelledby="q-h">
              <h2 id="q-h" className="display text-[26px]">
                Latest quakes
              </h2>
              <ol className="mt-1 divide-y divide-chalk">
                {quakes.map((q) => (
                  <li key={q.id}>
                    <QuakeLine q={q} teams={teams} tiers={d.tiers} fixture={fixtures.get(q.fixture)} />
                  </li>
                ))}
              </ol>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
