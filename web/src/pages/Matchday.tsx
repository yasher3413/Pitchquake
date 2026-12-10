import { Link } from "react-router";
import { useLiveQuakes, useOverview } from "../api/client";
import { ChaosLayout } from "../chaos/ChaosLayout";
import { FixtureCard } from "../components/FixtureCard";
import type { MatchView } from "../components/MatchTile";
import { ErrorState, Loading } from "../components/PageState";
import { kickoff } from "../lib/format";
import { teamMap } from "../lib/teams";
import { usePageTitle } from "../lib/usePageTitle";

/** The current matchday. While matches are on, the Chaos view; otherwise a
 * preview of what is at stake, with the replay one tap away. */
export function Matchday() {
  const ov = useOverview();
  const live = useLiveQuakes(Boolean(ov.data?.any_live));
  usePageTitle(ov.data ? `Matchday ${ov.data.matchday}` : "Matchday");
  if (ov.isPending) return <Loading label="Loading the matchday" />;
  if (ov.isError) return <ErrorState error={ov.error} retry={() => ov.refetch()} />;
  const d = ov.data;
  const teams = teamMap(d.teams);
  const fixtures = new Map(d.fixtures.map((f) => [f.id, { home: f.home, away: f.away }]));
  const quakes = (live.data?.quakes ?? []).filter((q) => fixtures.has(q.fixture));
  const latest = quakes[0] ?? null;

  if (d.any_live) {
    const matches: MatchView[] = d.fixtures.map((f) => ({
      id: f.id,
      home: f.home,
      away: f.away,
      score: f.score,
      status: f.status,
      clock: f.clock,
      probs: f.probs,
      kickoff: kickoff(f.utc),
    }));
    return (
      <ChaosLayout
        header={
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="inline-flex items-center gap-2 text-[13px] text-down">
                <span className="live-dot inline-block h-2 w-2 rounded-full bg-down" aria-hidden /> Live
              </p>
              <h1 className="display mt-1 text-[38px] md:text-[52px]">Matchday {d.matchday}</h1>
              <p className="text-ink-soft">Every goal re-simulates the league phase {d.sims.toLocaleString()} times. Updates every 30 seconds.</p>
            </div>
          </div>
        }
        matches={matches}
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
  for (const f of d.fixtures) {
    const day = new Date(f.utc).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
    byDay.set(day, [...(byDay.get(day) ?? []), f]);
  }
  return (
    <div className="mx-auto max-w-7xl px-4 pt-6 md:px-6 md:pt-10">
      <p className="text-[13px] text-ink-soft">Nothing is on right now</p>
      <h1 className="display mt-1 text-[40px] md:text-[60px]">Matchday {d.matchday}</h1>
      <p className="max-w-2xl text-ink-soft">
        {d.next_kickoff ? `Next kickoff ${kickoff(d.next_kickoff)}. ` : ""}
        When matches kick off this page becomes the live view: every score, the table as it stands, and each goal's
        quake across all 36 teams. Until then, here is what each result would do.
      </p>
      <div className="mt-5 flex flex-wrap gap-3">
        <Link
          to="/replay"
          className="rounded-[var(--radius)] bg-amber px-4 py-2 text-[14px] font-semibold text-night hover:brightness-110"
        >
          See it on a real final matchday
        </Link>
      </div>
      <div className="mt-10 grid gap-x-10 gap-y-8 md:grid-cols-2">
        {[...byDay.entries()].map(([day, fs]) => (
          <section key={day} aria-label={day}>
            <h2 className="display text-[24px]">{day}</h2>
            <div className="mt-1 divide-y divide-chalk">
              {fs.map((f) => (
                <FixtureCard key={f.id} f={f} teams={teams} tiers={d.tiers} stakesOpen />
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
