import { useLiveQuakes, useOverview } from "../api/client";
import { ClubPanel, ClubPicker } from "../components/ClubPanel";
import { LeagueTable } from "../components/LeagueTable";
import { MatchRow } from "../components/MatchRow";
import { TierKey } from "../components/OddsBar";
import { ErrorState, Loading } from "../components/PageState";
import { QuakeLine } from "../components/QuakeLine";
import { dayOf } from "../lib/format";
import { useLeague } from "../lib/league";
import { useMyTeam } from "../lib/prefs";
import { teamMap } from "../lib/teams";
import { useMedia } from "../lib/useMedia";
import { usePageTitle } from "../lib/usePageTitle";
import { standing } from "./Home";

/** A domestic league on the same engine: your club, the table with title,
 * Europe and relegation chances, this round's matches, and any quakes. */
export function LeagueHome() {
  const league = useLeague();
  const ov = useOverview(league.key);
  const live = useLiveQuakes(Boolean(ov.data?.any_live), league.key);
  const roomy = useMedia("(min-width: 700px)", true);
  const [myCode, setMyCode] = useMyTeam(league.key);
  usePageTitle(ov.data?.league.name ?? "");
  if (ov.isPending) return <Loading label="Simulating the season" />;
  if (ov.isError) return <ErrorState error={ov.error} retry={() => ov.refetch()} />;
  const d = ov.data;
  const teams = teamMap(d.teams);
  const mine = d.teams.find((t) => t.code === myCode) ?? null;
  const fixtures = new Map(d.fixtures.map((f) => [f.id, { home: f.home, away: f.away }]));
  const quakes = (live.data?.quakes ?? []).slice(0, 5);
  const columns = d.columns ?? d.tiers;
  const byDay = new Map<string, typeof d.fixtures>();
  for (const f of d.fixtures) byDay.set(dayOf(f.utc), [...(byDay.get(dayOf(f.utc)) ?? []), f]);

  return (
    <div className="mx-auto max-w-7xl px-4 pt-6 md:px-6 md:pt-9">
      <header className="max-w-3xl">
        <h1 className="display text-[34px] md:text-[46px]">
          {d.league.name} {d.league.season}
        </h1>
        <p className="mt-1.5 text-[16px] text-ink-soft">
          {standing(d, "round")} The rest of the season is played out {d.sims.toLocaleString("en-GB")} times with the
          league's own tiebreakers to work out each club's chances of the title, Europe, and relegation.
        </p>
        <p className="mt-2 text-[14px] text-ink-soft">
          An early version: the table, clubs, and matches work; the live matchday view and replays are Champions League
          only for now.
        </p>
      </header>
      {(d.awaiting_results || d.stale) && (
        <p role="status" className="mt-4 max-w-3xl rounded-md border border-line-strong bg-surface-2 px-3.5 py-2.5 text-[14px]">
          {d.awaiting_results
            ? "Some results have not reached the data feed yet. Until they do, those matches count as unplayed and are simulated like the rest."
            : "The data feed is not answering right now, so this is the last good update."}
        </p>
      )}

      <div className="mt-6">
        {mine ? (
          <ClubPanel code={mine.code} onChange={() => setMyCode(null)} />
        ) : myCode === null ? (
          <ClubPicker teams={d.teams} onPick={setMyCode} onSkip={() => setMyCode("none")} competition="Premier League" />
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
        <section aria-labelledby="t-h" className="min-w-0">
          <h2 id="t-h" className="display text-[28px]">
            The table, and each club's chances
          </h2>
          <div className="-mx-2 mt-4 sm:mx-0">
            <LeagueTable rows={d.table} teams={teams} tiers={d.tiers} columns={columns} compact={!roomy} mine={mine?.id} />
          </div>
          <TierKey tiers={d.tiers} className="mt-4" />
          <p className="note mt-2">
            Order follows the Premier League's rules during a season: points, goal difference, goals scored, and clubs
            still level share a place. The chances use the end-of-season rules, which add head-to-head points,
            head-to-head away goals, and a play-off.
          </p>
        </section>
        <aside className="min-w-0 space-y-10" aria-label="This round">
          <section aria-labelledby="r-h">
            <h2 id="r-h" className="display text-[26px]">
              Round {d.matchday}
            </h2>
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
          {quakes.length > 0 && (
            <section aria-labelledby="q-h">
              <h2 id="q-h" className="display text-[26px]">
                Latest quakes
              </h2>
              <ol className="mt-1 divide-y divide-line">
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
