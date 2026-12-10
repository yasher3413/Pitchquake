import { Link } from "react-router";
import { useLiveQuakes, useOverview } from "../api/client";
import { ChaosLayout, type MatchView } from "../chaos/ChaosLayout";
import { MatchRow } from "../components/MatchRow";
import { ErrorState, Loading } from "../components/PageState";
import { dayOf, kickoff } from "../lib/format";
import { useMyTeam } from "../lib/prefs";
import { teamMap } from "../lib/teams";
import { usePageTitle } from "../lib/usePageTitle";

/** The current matchday. While matches are on, the live view of every score,
 * the table, and each goal; otherwise the fixtures and their chances. */
export function Matchday() {
  const ov = useOverview();
  const live = useLiveQuakes(Boolean(ov.data?.any_live));
  const [myCode] = useMyTeam("ucl");
  usePageTitle(ov.data ? `Matchday ${ov.data.matchday}` : "Matchday");
  if (ov.isPending) return <Loading label="Loading the matchday" />;
  if (ov.isError) return <ErrorState error={ov.error} retry={() => ov.refetch()} />;
  const d = ov.data;
  const teams = teamMap(d.teams);
  const mine = d.teams.find((t) => t.code === myCode)?.id ?? null;
  const fixtures = new Map(d.fixtures.map((f) => [f.id, { home: f.home, away: f.away }]));
  const quakes = (live.data?.quakes ?? []).filter((q) => fixtures.has(q.fixture));
  const latest = quakes[0] ?? null;

  if (d.any_live) {
    const matches: MatchView[] = d.fixtures;
    return (
      <ChaosLayout
        header={
          <div className="max-w-3xl">
            <p className="inline-flex items-center gap-2 font-semibold text-live">
              <span className="live-dot inline-block h-2 w-2 rounded-full bg-live" aria-hidden /> Live now
            </p>
            <h1 className="display mt-1 text-[32px] md:text-[44px]">Matchday {d.matchday}</h1>
            <p className="mt-1.5 text-[16px] text-ink-soft">
              Every score, the table as it stands, and each goal with the clubs it moved. After every goal the rest of
              the league phase is played out {d.sims.toLocaleString("en-GB")} times. Scores update every 30 seconds.
            </p>
          </div>
        }
        matches={matches}
        matchHref={(id) => `/match/${id}`}
        mine={mine}
        rows={d.table}
        teams={teams}
        tiers={d.tiers}
        quakes={quakes}
        latest={latest}
        fixtures={fixtures}
      />
    );
  }

  const byDay = new Map<string, typeof d.fixtures>();
  for (const f of d.fixtures) byDay.set(dayOf(f.utc), [...(byDay.get(dayOf(f.utc)) ?? []), f]);
  return (
    <div className="mx-auto max-w-6xl px-4 pt-6 md:px-6 md:pt-9">
      <h1 className="display text-[34px] md:text-[46px]">Matchday {d.matchday}</h1>
      <p className="mt-1.5 max-w-3xl text-[16px] text-ink-soft">
        Nothing is being played right now.{d.next_kickoff ? ` Next kickoff ${kickoff(d.next_kickoff)}.` : ""} When the
        matches start, this page shows every score, the table as it stands, and each goal with the clubs it moved. Until
        then, open any match to see what each result would do.
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        <Link to="/replay" className="btn btn-primary">
          Watch a final matchday replay
        </Link>
      </div>
      <div className="mt-10 grid gap-x-10 gap-y-8 md:grid-cols-2">
        {[...byDay.entries()].map(([day, fs]) => (
          <section key={day} aria-label={day}>
            <h2 className="display text-[23px]">{day}</h2>
            <div className="mt-2 divide-y divide-line">
              {fs.map((f) => (
                <MatchRow key={f.id} f={f} teams={teams} to={`/match/${f.id}`} mine={mine} timeOnly />
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
