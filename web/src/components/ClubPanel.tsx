import { Link } from "react-router";
import { useTeam } from "../api/client";
import type { Fixture, Outcome, Team, TeamDetail, Tier, TierOdds } from "../api/types";
import { kickoff, pct } from "../lib/format";
import { colProb, colTitle, focusCol, ordinal, useLeague } from "../lib/league";
import { tierColor, tierInk } from "./OddsBar";
import { Chip, Shirt } from "./TeamChip";

/** First visit: which club do you follow? Skipping is one tap. */
export function ClubPicker({
  teams,
  onPick,
  onSkip,
  competition,
}: {
  teams: Team[];
  onPick: (code: string) => void;
  onSkip: () => void;
  competition: string;
}) {
  const sorted = [...teams].sort((a, b) => a.name.localeCompare(b.name));
  return (
    <section aria-labelledby="pick-h" className="card p-5 md:p-6">
      <h2 id="pick-h" className="display text-[26px] md:text-[30px]">
        Which club do you follow?
      </h2>
      <p className="note mt-1">
        Pick one to see its chances, its next match, and who to root for in the other {competition} matches. You can
        change it at any time, and it stays on this device.
      </p>
      <ul className="mt-4 grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-6">
        {sorted.map((t) => (
          <li key={t.id}>
            <button
              onClick={() => onPick(t.code)}
              className="flex w-full items-center gap-2 rounded-md border border-line bg-bg px-2.5 py-2 text-left text-[14px] hover:border-line-strong hover:bg-surface-2"
            >
              <Chip color={t.color} size={11} />
              <span className="truncate">{t.name}</span>
            </button>
          </li>
        ))}
      </ul>
      <button onClick={onSkip} className="btn btn-quiet mt-4">
        Skip, show me the whole competition
      </button>
    </section>
  );
}

/** A sentence a fan can read aloud: "Arsenal have an 83% chance of a top-8
 * finish (round of 16) and 17% of 9th to 24th (knockout play-off)." */
export function oddsSentence(name: string, odds: TierOdds, tiers: Tier[]): string {
  const parts = tiers
    .map((t, i) => ({ t, i, p: odds[t.key] ?? 0 }))
    .filter((x) => x.p >= 0.005);
  if (parts.length === 0) return "";
  const phrase = (t: Tier) => {
    const where =
      t.from === 1 && t.to === 1
        ? "finishing first"
        : t.from === 1
          ? `a top-${t.to} finish`
          : t.from === t.to
            ? `finishing ${ordinal(t.from)}`
            : `${ordinal(t.from)} to ${ordinal(t.to)}`;
    return `${where} (${t.label.toLowerCase()})`;
  };
  const said = parts.map((x, k) => `${k === 0 ? `${pct(x.p)} chance of` : `${pct(x.p)} of`} ${phrase(x.t)}`);
  const list = said.length > 1 ? `${said.slice(0, -1).join(", ")} and ${said[said.length - 1]}` : said[0];
  const article = /^(8|11|18)/.test(pct(parts[0].p)) ? "an" : "a";
  return `${name} have ${article} ${list}.`;
}

/** The club's chances as one wide bar, each outcome labeled where it fits. */
export function BigOddsBar({ odds, tiers }: { odds: TierOdds; tiers: Tier[] }) {
  return (
    <div
      className="flex h-14 w-full gap-[2px] overflow-hidden rounded-[var(--radius)] md:h-16"
      role="img"
      aria-label={tiers.map((t) => `${t.label} ${pct(odds[t.key])}`).join(", ")}
    >
      {tiers.map((t, i) => {
        const v = odds[t.key] ?? 0;
        if (v <= 0.002) return null;
        return (
          <div
            key={t.key}
            className="flex h-full min-w-0 flex-col justify-center overflow-hidden px-3 transition-[width] duration-700"
            style={{ width: `${v * 100}%`, background: tierColor(i, tiers.length), color: tierInk(i, tiers.length) }}
          >
            {v >= 0.12 && (
              <>
                <span className="score text-[26px] md:text-[32px]">{pct(v)}</span>
                <span className="truncate text-[12px] font-semibold leading-tight">{v >= 0.45 ? t.label : t.short}</span>
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}

const OUT: Outcome[] = ["home", "draw", "away"];

/** The visitor's club: its chances in words and as a bar, what its next
 * result would do, and which other results to root for. */
export function ClubPanel({ code, onChange }: { code: string; onChange: () => void }) {
  const league = useLeague();
  const q = useTeam(code, league.key);
  if (q.isPending) {
    return <div className="card h-[22rem] animate-pulse p-5" aria-busy="true" aria-label="Loading your club" />;
  }
  if (q.isError) {
    return (
      <div className="card p-5">
        <p>Your club ({code}) did not load: {(q.error as Error).message}</p>
        <button onClick={onChange} className="btn btn-quiet mt-3">
          Pick another club
        </button>
      </div>
    );
  }
  const d = q.data;
  const me = d.team;
  return (
    <section aria-labelledby="club-h" className="card overflow-hidden">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line px-5 py-4 md:px-6">
        <Shirt color={me.color} size={46} />
        <div className="min-w-0">
          <h2 id="club-h" className="display text-[28px] md:text-[34px]">
            {me.name}
          </h2>
          <p className="text-[14px] text-ink-soft">
            {ordinal(d.row.rank)} with {d.row.points} points from {d.row.played} matches
          </p>
        </div>
        <div className="ml-auto flex flex-wrap gap-2">
          <Link to={`${league.base}/team/${me.code}`} className="btn btn-primary">
            Club page
          </Link>
          <button onClick={onChange} className="btn btn-quiet">
            Change club
          </button>
        </div>
      </div>

      <div className="px-5 py-5 md:px-6">
        <ClubOutlook d={d} />
      </div>
    </section>
  );
}

/** A club's outlook: its chances in words and as a bar, what its next result
 * would do, and which other results to root for. */
export function ClubOutlook({ d }: { d: TeamDetail }) {
  const league = useLeague();
  const me = d.team;
  const odds = d.row.odds ?? {};
  const teams = new Map(d.teams.map((t) => [t.id, t]));
  const next = d.fixtures.find((f) => f.status !== "FINISHED");
  const focus = focusCol(odds, d.tiers);
  const rootFor = whoToRootFor(d.elsewhere ?? [], teams, d.tiers, focus);
  return (
      <div className="grid gap-x-8 gap-y-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <div>
          <p className="text-[17px] leading-snug">{oddsSentence(me.name, odds, d.tiers)}</p>
          <div className="mt-3">
            <BigOddsBar odds={odds} tiers={d.tiers} />
          </div>
          {next && <NextMatch f={next} me={me} teams={teams} tiers={d.tiers} focus={focus} base={league.base} />}
        </div>
        <div>
          <h3 className="display text-[21px]">Who to root for</h3>
          {rootFor.length > 0 ? (
            <>
              <p className="note mt-0.5">
                The other results that matter most for {me.name}'s {colTitle(focus, d.tiers).toLowerCase()} chance: what
                it would be if each goes their way, and at worst.
              </p>
              <ol className="mt-2 divide-y divide-line">
                {rootFor.slice(0, 5).map((r) => (
                  <li key={r.f.id}>
                    <Link to={`${league.base}/match/${r.f.id}`} className="flex items-baseline justify-between gap-3 py-2 hover:bg-surface-2">
                      <span className="min-w-0">
                        <span className="font-semibold">{r.text}</span>
                        <span className="block text-[13px] text-ink-soft">{kickoff(r.f.utc)}</span>
                      </span>
                      <span className="shrink-0 text-right text-[14px]">
                        <span className="font-semibold good">{pct(r.best)}</span>
                        <span className="block text-[12px] text-ink-soft">{pct(r.worst)} at worst</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ol>
            </>
          ) : (
            <p className="note mt-1">
              {d.elsewhere && d.elsewhere.length > 0
                ? `No other match this round moves ${me.name}'s chances by more than half a point.`
                : "Results elsewhere will show here once the next round is scheduled."}
            </p>
          )}
        </div>
      </div>
  );
}

function NextMatch({
  f,
  me,
  teams,
  tiers,
  focus,
  base,
}: {
  f: Fixture;
  me: Team;
  teams: Map<number, Team>;
  tiers: Tier[];
  focus: Tier;
  base: string;
}) {
  const home = f.home === me.id;
  const opp = teams.get(home ? f.away : f.home);
  const order: [string, Outcome, number | undefined][] = [
    ["Win", home ? "home" : "away", f.probs?.[home ? 0 : 2]],
    ["Draw", "draw", f.probs?.[1]],
    ["Lose", home ? "away" : "home", f.probs?.[home ? 2 : 0]],
  ];
  return (
    <Link to={`${base}/match/${f.id}`} className="mt-5 block rounded-[var(--radius)] border border-line p-4 hover:border-line-strong">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="font-semibold">
          {f.status === "LIVE" ? "Playing now" : "Next"}: {home ? "v" : "at"} {opp?.name}
        </span>
        <span className="text-[14px] text-ink-soft">{f.status === "LIVE" ? f.clock : kickoff(f.utc)}</span>
      </div>
      {f.given && (
        <>
          <p className="mt-1 text-[13px] text-ink-soft">
            {me.name}'s {colTitle(focus, tiers).toLowerCase()} chance if they win, draw, or lose
          </p>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {order.map(([label, o, p]) => (
              <div key={label} className="rounded-md bg-surface-2 px-3 py-2">
                <div className="text-[14px] font-semibold">{label}</div>
                {p != null && <div className="text-[12px] text-ink-soft">{pct(p)} likely</div>}
                <div className="score text-[28px]">{pct(colProb(f.given?.[o] as TierOdds | undefined, tiers, focus))}</div>
              </div>
            ))}
          </div>
        </>
      )}
    </Link>
  );
}

/** Other matches this round, ranked by how much their result moves this
 * club's most uncertain chance, phrased as the result to hope for. */
function whoToRootFor(fixtures: Fixture[], teams: Map<number, Team>, tiers: Tier[], focus: Tier) {
  const out: { f: Fixture; text: string; swing: number; best: number; worst: number }[] = [];
  for (const f of fixtures) {
    if (!f.given) continue;
    const vals = OUT.map((o) => ({ o, v: colProb(f.given?.[o] as TierOdds | undefined, tiers, focus) ?? 0 }));
    const best = vals.reduce((a, b) => (b.v > a.v ? b : a));
    const worst = vals.reduce((a, b) => (b.v < a.v ? b : a));
    const swing = best.v - worst.v;
    if (swing < 0.005) continue;
    const h = teams.get(f.home)?.name ?? "Home";
    const a = teams.get(f.away)?.name ?? "away";
    const text =
      best.o === "draw" ? `A draw between ${h} and ${a}` : best.o === "home" ? `${h} to beat ${a}` : `${a} to win at ${h}`;
    out.push({ f, text, swing, best: best.v, worst: worst.v });
  }
  return out.sort((x, y) => y.swing - x.swing);
}
