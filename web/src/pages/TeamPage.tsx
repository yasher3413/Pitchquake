import { useState } from "react";
import { Link, useParams } from "react-router";
import { useTeam } from "../api/client";
import type { Fixture, Outcome, Team, Tier, TierOdds } from "../api/types";
import { tierColor } from "../components/OddsBar";
import { ErrorState, Loading } from "../components/PageState";
import { QuakeLine } from "../components/QuakeLine";
import { Chip } from "../components/TeamChip";
import { kickoff, pct } from "../lib/format";
import { teamMap } from "../lib/teams";
import { usePageTitle } from "../lib/usePageTitle";
import { colProb, useLeague } from "../lib/league";

export function TeamPage() {
  const { code = "" } = useParams();
  const league = useLeague();
  const q = useTeam(code, league.key);
  const [all, setAll] = useState(false);
  usePageTitle(q.data ? q.data.team.name : code.toUpperCase());
  if (q.isPending) return <Loading label="Loading the team" />;
  if (q.isError) return <ErrorState error={q.error} retry={() => q.refetch()} />;
  const d = q.data;
  const teams = teamMap(d.teams);
  const odds = d.row.odds ?? {};
  const fixtures = new Map(d.fixtures.map((f) => [f.id, { home: f.home, away: f.away }]));
  const likely = d.positions.indexOf(Math.max(...d.positions)) + 1;
  // Long seasons: played matches, then the next five, unless asked for all.
  const firstOpen = d.fixtures.findIndex((f) => f.status !== "FINISHED");
  const cut = firstOpen < 0 ? d.fixtures.length : firstOpen + 5;
  const visibleFixtures = all ? d.fixtures : d.fixtures.slice(0, cut);
  const hidden = d.fixtures.length - visibleFixtures.length;

  return (
    <div className="mx-auto max-w-6xl px-4 pt-6 md:px-6 md:pt-10">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div className="flex items-center gap-4">
          <Chip color={d.team.color} size={44} />
          <div>
            <h1 className="display text-[44px] md:text-[64px]">{d.team.name}</h1>
            <p className="text-ink-soft">
              {ordinal(d.row.rank)} on {d.row.points} points after {d.row.played} matches. Rating {d.team.elo} Elo.
            </p>
          </div>
        </div>
      </div>

      <BigOddsBar odds={odds} tiers={d.tiers} />

      <div className="mt-12 grid gap-12 lg:grid-cols-2">
        <section aria-labelledby="hist-h">
          <h2 id="hist-h" className="display text-[28px]">
            Odds, matchday by matchday
          </h2>
          <p className="text-[13px] text-ink-soft">Share of simulations ending in each outcome after each matchday.</p>
          <HistoryChart history={d.history} tiers={d.tiers} />
        </section>
        <section aria-labelledby="pos-h">
          <h2 id="pos-h" className="display text-[28px]">
            Where they finish
          </h2>
          <p className="text-[13px] text-ink-soft">
            Final position across the simulations. Most likely: {ordinal(likely)} ({pct(d.positions[likely - 1])}).
          </p>
          <PositionChart positions={d.positions} tiers={d.tiers} />
        </section>
      </div>

      <section aria-labelledby="fx-h" className="mt-12">
        <h2 id="fx-h" className="display text-[28px]">
          Matches
        </h2>
        <ol className="mt-2 divide-y divide-chalk">
          {visibleFixtures.map((f) => (
            <FixtureLine
              key={f.id}
              f={f}
              me={d.team}
              teams={teams}
              tiers={d.tiers}
              rows={d.columns && d.columns.length !== d.tiers.length ? d.columns : d.tiers.slice(0, -1)}
              base={league.base}
            />
          ))}
        </ol>
        {hidden > 0 && (
          <button
            onClick={() => setAll(true)}
            className="mt-3 rounded-[var(--radius)] border border-chalk-bright px-3 py-2 text-[14px] hover:border-ink-soft"
          >
            Show all {d.fixtures.length} matches
          </button>
        )}
      </section>

      {d.quakes.length > 0 && (
        <section aria-labelledby="tq-h" className="mt-12 max-w-2xl">
          <h2 id="tq-h" className="display text-[28px]">
            Quakes that moved {d.team.name}
          </h2>
          <ol className="mt-1 divide-y divide-chalk">
            {[...d.quakes].reverse().map((q2) => (
              <li key={q2.id}>
                <QuakeLine q={q2} teams={teams} tiers={d.tiers} fixture={fixtures.get(q2.fixture)} />
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}

/** The team's odds as one wide bar, each outcome labeled where it fits. */
function BigOddsBar({ odds, tiers }: { odds: TierOdds; tiers: Tier[] }) {
  return (
    <figure className="mt-8">
      <div className="flex h-16 w-full overflow-hidden rounded-[var(--radius)] bg-chalk md:h-20" role="img" aria-label={tiers.map((t) => `${t.label} ${pct(odds[t.key])}`).join(", ")}>
        {tiers.map((t, i) => {
          const v = odds[t.key] ?? 0;
          if (v <= 0) return null;
          const dark = i === 0;
          return (
            <div
              key={t.key}
              className="flex h-full min-w-0 flex-col justify-center overflow-hidden px-3 transition-[width] duration-700"
              style={{ width: `${v * 100}%`, background: tierColor(i, tiers.length), color: dark || (tiers.length >= 5 && i === 1) ? "var(--night)" : "var(--ink)" }}
            >
              {v >= 0.14 && (
                <>
                  <span className="display text-[30px] leading-none md:text-[40px]">{pct(v)}</span>
                  <span className="truncate text-[12px] font-medium opacity-80">{t.label}</span>
                </>
              )}
            </div>
          );
        })}
      </div>
      <figcaption className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-ink-soft">
        {tiers.map((t, i) => (
          <span key={t.key} className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2 w-2 rounded-full" style={{ background: tierColor(i, tiers.length) }} />
            {t.label} <span className="font-semibold text-ink">{pct(odds[t.key])}</span>
          </span>
        ))}
      </figcaption>
    </figure>
  );
}

function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] ?? s[v] ?? s[0]}`;
}

function FixtureLine({
  f,
  me,
  teams,
  tiers,
  rows,
  base,
}: {
  f: Fixture;
  me: Team;
  teams: Map<number, Team>;
  tiers: Tier[];
  rows: Tier[];
  base: string;
}) {
  const home = f.home === me.id;
  const opp = teams.get(home ? f.away : f.home);
  const mine = home ? "home" : "away";
  const theirs = home ? "away" : "home";
  let result: string | null = null;
  if (f.score && f.status === "FINISHED") {
    const [a, b] = home ? f.score : [f.score[1], f.score[0]];
    result = a > b ? "W" : a === b ? "D" : "L";
  }
  const outcomes: [string, Outcome][] = [
    ["Win", mine],
    ["Draw", "draw"],
    ["Lose", theirs],
  ];
  return (
    <li className="grid grid-cols-[2.2rem_1fr_auto] items-center gap-3 py-3 md:grid-cols-[2.2rem_minmax(0,1fr)_minmax(0,1.3fr)]">
      <span className="display text-[18px] text-ink-soft">{f.matchday}</span>
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span className="text-[12px] text-ink-soft">{home ? "v" : "at"}</span>
          {opp && <Chip color={opp.color} size={9} />}
          <Link to={`${base}/team/${opp?.code}`} className="truncate font-semibold hover:text-amber">
            {opp?.name}
          </Link>
        </div>
        <div className="text-[12px] text-ink-soft">
          {f.status === "FINISHED"
            ? "Full time"
            : f.status === "LIVE"
              ? `Live, ${f.clock}`
              : f.status === "PENDING"
                ? "Result pending"
                : kickoff(f.utc)}
        </div>
      </div>
      <div className="col-span-3 md:col-span-1">
        {result && f.score ? (
          <span className="inline-flex items-center gap-2">
            <span
              className={`display inline-flex h-7 w-7 items-center justify-center rounded-[4px] text-[17px] ${
                result === "W" ? "bg-up/20 text-up" : result === "L" ? "bg-down/20 text-down" : "bg-chalk text-ink"
              }`}
            >
              {result}
            </span>
            <span className="display text-[20px] tabular-nums">
              {home ? f.score[0] : f.score[1]}
              {"–"}
              {home ? f.score[1] : f.score[0]}
            </span>
          </span>
        ) : f.given ? (
          <table className="w-full text-[12px] tabular-nums">
            <caption className="sr-only">Odds after each result</caption>
            <thead>
              <tr className="text-ink-soft">
                <th className="text-left font-normal">If they</th>
                {outcomes.map(([label, o]) => (
                  <th key={label} className="text-right font-normal">
                    {label} {f.probs ? `(${pct(f.probs[o === "home" ? 0 : o === "draw" ? 1 : 2])})` : ""}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows
                .filter((t) => outcomes.some(([, o]) => (colProb(f.given?.[o] as TierOdds | undefined, tiers, t) ?? 0) >= 0.005))
                .map((t) => (
                <tr key={t.key}>
                  <td className="text-ink-soft">{t.short}</td>
                  {outcomes.map(([label, o]) => (
                    <td key={label} className="text-right">
                      {pct(colProb(f.given?.[o] as TierOdds | undefined, tiers, t))}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        ) : f.probs ? (
          <span className="text-[12px] text-ink-soft">
            Win {pct(f.probs[home ? 0 : 2])}, draw {pct(f.probs[1])}
          </span>
        ) : null}
      </div>
    </li>
  );
}

function HistoryChart({ history, tiers }: { history: { label: string; odds: TierOdds | null }[]; tiers: Tier[] }) {
  const pts = history.filter((h) => h.odds);
  if (pts.length < 2) {
    return <p className="mt-4 text-[14px] text-ink-soft">The chart fills in once a matchday has been played.</p>;
  }
  const W = 560;
  const H = 220;
  const padL = 34;
  const padB = 26;
  const padR = 22;
  const x = (i: number) => padL + (i / (pts.length - 1)) * (W - padL - padR);
  const y = (v: number) => 8 + (1 - v) * (H - padB - 8);
  // Stacked areas, best tier on top.
  const layers = tiers.map((_, ti) => {
    const lower = (o: TierOdds) => tiers.slice(ti + 1).reduce((s, t) => s + (o[t.key] ?? 0), 0);
    const upper = (o: TierOdds) => lower(o) + (o[tiers[ti].key] ?? 0);
    const top = pts.map((p, i) => `${x(i)},${y(upper(p.odds!))}`);
    const bottom = pts.map((p, i) => `${x(i)},${y(lower(p.odds!))}`).reverse();
    return `M${top.join("L")}L${bottom.join("L")}Z`;
  });
  return (
    <figure className="mt-3">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Odds after each matchday">
        {[0, 0.5, 1].map((v) => (
          <g key={v}>
            <line x1={padL} x2={W - padR} y1={y(v)} y2={y(v)} stroke="var(--chalk)" />
            <text x={padL - 6} y={y(v) + 4} textAnchor="end" fontSize="11" fill="var(--ink-soft)">
              {v * 100}%
            </text>
          </g>
        ))}
        {layers.map((d, i) => (
          <path key={tiers[i].key} d={d} fill={tierColor(i, tiers.length)} opacity={0.92} />
        ))}
        {pts.map((p, i) => (
          <text key={p.label} x={x(i)} y={H - 8} textAnchor="middle" fontSize="11" fill="var(--ink-soft)">
            {i === 0 ? "Start" : `MD${p.label.replace(/\D+/g, "")}`}
          </text>
        ))}
      </svg>
      <figcaption className="sr-only">
        {pts.map((p) => `${p.label}: ${tiers.map((t) => `${t.label} ${pct(p.odds![t.key])}`).join(", ")}`).join(". ")}
      </figcaption>
    </figure>
  );
}

function PositionChart({ positions, tiers }: { positions: number[]; tiers: Tier[] }) {
  if (positions.length === 0) {
    return <p className="mt-4 text-[14px] text-ink-soft">Finishing positions appear after the next simulation run.</p>;
  }
  const max = Math.max(...positions, 0.0001);
  const W = 560;
  const H = 200;
  const bw = (W - 8) / positions.length;
  const tierOf = (pos: number) => tiers.findIndex((t) => pos >= t.from && pos <= t.to);
  return (
    <figure className="mt-3">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Chance of each final position">
        {positions.map((p, i) => {
          const h = (p / max) * (H - 30);
          return (
            <rect key={i} x={4 + i * bw + 1} y={H - 20 - h} width={bw - 2} height={Math.max(h, p > 0 ? 1.5 : 0)} rx={1.5} fill={tierColor(tierOf(i + 1), tiers.length)}>
              <title>{`${ordinal(i + 1)}: ${pct(p, 1)}`}</title>
            </rect>
          );
        })}
        {[1, ...tiers.map((t) => t.to)]
          .filter((pos, i, all) => i === 0 || pos - all[i - 1] >= 3 || i === all.length - 1)
          .map((pos) => (
          <text key={pos} x={4 + (pos - 0.5) * bw} y={H - 4} textAnchor="middle" fontSize="11" fill="var(--ink-soft)">
            {pos}
          </text>
        ))}
      </svg>
    </figure>
  );
}
