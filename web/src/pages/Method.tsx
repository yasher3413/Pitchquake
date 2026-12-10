import type { ReactNode } from "react";
import { Link } from "react-router";
import { usePageTitle } from "../lib/usePageTitle";

const RULES = [
  "Points",
  "Goal difference",
  "Goals scored",
  "Away goals scored",
  "Wins",
  "Away wins",
  "Points collected by all of a team's league phase opponents",
  "Goal difference of all of a team's opponents",
  "Goals scored by all of a team's opponents",
  "Fewer disciplinary points (yellow card 1, red card 3, sent off for two yellows 3)",
  "Higher club coefficient",
];

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-24 border-t border-chalk pt-8">
      <h2 id={`${id}-h`} className="display text-[30px]">
        {title}
      </h2>
      <div className="mt-3 max-w-[68ch] space-y-3 text-[15px] leading-relaxed text-ink/90">{children}</div>
    </section>
  );
}

export function Method() {
  usePageTitle("How it works");
  return (
    <div className="mx-auto max-w-4xl px-4 pt-6 md:px-6 md:pt-10">
      <h1 className="display text-[44px] md:text-[64px]">How it works</h1>
      <p className="max-w-[60ch] text-[17px] text-ink-soft">
        A goal changes more than one match. Pitchquake measures how far each goal moves all 36 teams' chances of
        finishing in the top 8, in 9th to 24th, or out.
      </p>

      <div className="mt-10 space-y-10">
        <Section id="odds" title="The odds">
          <p>
            After every goal, and every few minutes of play, Pitchquake plays out the rest of the league phase 50,000
            times. Each simulated match draws goals for both sides from Poisson distributions whose averages come from
            the two teams' ratings and home advantage. A match that is on starts from its current score, with only the
            minutes left to play. Goals come a little more often late in matches, and the model allows for that.
          </p>
          <p>
            Each simulated league is ranked with UEFA's real tiebreakers, and the odds are the share of simulations in
            which a team lands in each band: 1 to 8 (round of 16), 9 to 24 (knockout play-off), 25 to 36 (out).
          </p>
        </Section>

        <Section id="quakes" title="Quakes and magnitude">
          <p>
            A quake is one goal's effect on the whole league. The league is simulated twice at the moment of the
            goal, once without it and once with it, using exactly the same random numbers for every other match, so
            the difference is the goal and not luck of the draw.
          </p>
          <p>
            Magnitude adds up how much odds moved across all 36 teams and puts it on a 0 to 10 scale that grows like
            its seismic namesake: roughly, each extra point means double the movement. A goal that nudges a few teams
            by a point or two is around 1 to 3. On the 2025-26 final matchday the typical goal was a 6, and the biggest
            (Sporting's 90+4 winner that pushed Real Madrid out of the top 8, Chelsea's 82nd-minute winner at Napoli,
            and Trubin's 90+8 header for Benfica that sent Marseille out) were all above 8.
          </p>
        </Section>

        <Section id="ratings" title="Team ratings">
          <p>
            Ratings are an Elo model built from about 10,000 results since the 2023-24 season: the Champions League and
            the Premier League, LaLiga, Bundesliga, Serie A, Ligue 1, Eredivisie and Primeira Liga. European results
            carry more weight, because they are what tells one league's scale from another's. Clubs seen only in
            Europe start at a lower base. The goal model's three numbers (base scoring rate, home advantage, and how
            much a rating gap matters) were fitted to 440 Champions League matches, each with the ratings both teams
            had before kickoff.
          </p>
          <p className="text-ink-soft">
            Limits: ratings know results, not injuries, transfers or lineups. Clubs from leagues outside the data are
            rated from their European matches alone.
          </p>
        </Section>

        <Section id="tiebreakers" title="Tiebreakers">
          <p>
            When teams finish level on points, UEFA separates them in this order (Regulations of the UEFA Champions
            League 2026/27, Article 18.01). None of the criteria are head to head.
          </p>
          <ol className="list-decimal space-y-1 pl-6 text-[14px]">
            {RULES.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ol>
          <p>
            Between matchdays 1 and 7, the table UEFA shows uses only the first six (points to away wins); teams still
            level share a place and are listed alphabetically. Pitchquake's table follows that rule. Its odds always
            use the full list, because they are about the final table.
          </p>
          <p className="text-ink-soft">
            Disciplinary points are not in the data feed, so every team is treated as level on them. Club coefficients
            come from UEFA's published list via the league phase pot tables. Applied to all 144 results of 2025-26,
            these rules reproduce the official final table in every position.
          </p>
          <p className="text-[13px]">
            Source:{" "}
            <a
              className="underline"
              href="https://documents.uefa.com/r/Regulations-of-the-UEFA-Champions-League-2026/27/Article-18-Equality-of-points-league-phase-Online"
            >
              UEFA Champions League Regulations 2026/27, Article 18
            </a>
            .
          </p>
        </Section>

        <Section id="data" title="Data">
          <p>
            Fixtures, live scores and results come from football-data.org, checked every 30 seconds while matches are on.
            The free feed gives scores, not goal events, so a goal is recognized as a score that went up between two
            checks. Its scorer is not named live; the minute is estimated from the kickoff time.
          </p>
          <p>
            The replay uses real results only. Goal minutes and scorers for the 2025-26 Matchday 8 come from the
            Wikipedia article on that league phase, where each match cites UEFA's official full-time summary, and
            every one was checked against football-data.org's half-time and full-time scores.
          </p>
          <p className="text-ink-soft">
            Pitchquake is an independent project. It is not affiliated with or endorsed by UEFA or any club, and it
            uses no club crests or competition marks.
          </p>
        </Section>
      </div>
      <p className="mt-12">
        <Link to="/replay" className="text-amber underline">
          See it on a real final matchday
        </Link>
      </p>
    </div>
  );
}
