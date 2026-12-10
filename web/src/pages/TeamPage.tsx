import { useState } from "react";
import { Link, useParams } from "react-router";
import { useTeam } from "../api/client";
import type { Fixture, Outcome, Quake, Team, Tier, TierOdds } from "../api/types";
import { ClubOutlook } from "../components/ClubPanel";
import { TierKey, tierColor } from "../components/OddsBar";
import { ErrorState, Loading } from "../components/PageState";
import { QuakeLine } from "../components/QuakeLine";
import { Chip, Shirt } from "../components/TeamChip";
import { kickoff, pct } from "../lib/format";
import { colProb, colTitle, focusCol, ordinal, useLeague } from "../lib/league";
import { useMyTeam } from "../lib/prefs";
import { teamMap } from "../lib/teams";
import { usePageTitle } from "../lib/usePageTitle";

export function TeamPage() {
  const { code = "" } = useParams();
  const league = useLeague();
  const q = useTeam(code, league.key);
  const [myCode, setMyCode] = useMyTeam(league.key);
  const [all, setAll] = useState(false);
  usePageTitle(q.data ? q.data.team.name : code.toUpperCase());
  if (q.isPending) return <Loading label="Loading the club" />;
  if (q.isError) return <ErrorState error={q.error} retry={() => q.refetch()} />;
  const d = q.data;
  const teams = teamMap(d.teams);
  const fixtures = new Map(d.fixtures.map((f) => [f.id, { home: f.home, away: f.away }]));
  const likely = d.positions.indexOf(Math.max(...d.positions)) + 1;
  const focus = focusCol(d.row.odds, d.tiers);
  // Long seasons: the last eight played and the next five, unless asked for all.
  const open = d.fixtures.findIndex((f) => f.status !== "FINISHED");
  const now = open < 0 ? d.fixtures.length : open;
  const visibleFixtures = all ? d.fixtures : d.fixtures.slice(Math.max(0, now - 8), now + 5);
  const hidden = d.fixtures.length - visibleFixtures.length;
  const following = myCode === d.team.code;
  const round = league.key === "ucl" ? "Matchday" : "Round";

  return (
    <div className="mx-auto max-w-6xl px-4 pt-6 md:px-6 md:pt-9">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <Shirt color={d.team.color} size={64} />
        <div className="min-w-0">
          <h1 className="display text-[38px] md:text-[54px]">{d.team.name}</h1>
          <p className="text-[16px] text-ink-soft">
            {ordinal(d.row.rank)} with {d.row.points} points from {d.row.played} matches ({d.row.won} won,{" "}
            {d.row.drawn} drawn, {d.row.lost} lost).
          </p>
        </div>
        <button
          onClick={() => setMyCode(following ? "none" : d.team.code)}
          className={`btn ml-auto ${following ? "btn-quiet" : "btn-primary"}`}
          aria-pressed={following}
        >
          {following ? "Following" : "Follow this club"}
        </button>
      </div>

      <div className="mt-8">
        <ClubOutlook d={d} />
      </div>

      <div className="mt-14 grid gap-12 lg:grid-cols-2">
        <section aria-labelledby="hist-h">
          <h2 id="hist-h" className="display text-[26px]">
            Chances after each {round.toLowerCase()}
          </h2>
          <p className="note mt-1">How {d.team.name}'s chances of each outcome have moved as the results came in.</p>
          <HistoryChart history={d.history} tiers={d.tiers} round={round} />
        </section>
        <section aria-labelledby="pos-h">
          <h2 id="pos-h" className="display text-[26px]">
            Where they could finish
          </h2>
          <p className="note mt-1">
            Each bar is a final position. Taller means more likely. Most likely: {ordinal(likely)} ({pct(d.positions[likely - 1])}).
          </p>
          <PositionChart positions={d.positions} tiers={d.tiers} />
          <TierKey tiers={d.tiers} className="mt-3" />
        </section>
      </div>

      <section aria-labelledby="fx-h" className="mt-14">
        <h2 id="fx-h" className="display text-[26px]">
          Matches
        </h2>
        <p className="note mt-1">
          For matches still to come: {d.team.name}'s {colTitle(focus, d.tiers).toLowerCase()} chance after a win, a draw,
          or a loss. Tap a match for the full picture.
        </p>
        <ol className="mt-3 divide-y divide-line border-y border-line">
          {visibleFixtures.map((f) => (
            <FixtureLine key={f.id} f={f} me={d.team} teams={teams} tiers={d.tiers} focus={focus} base={league.base} round={round} />
          ))}
        </ol>
        {hidden > 0 && (
          <button onClick={() => setAll(true)} className="btn btn-quiet mt-3">
            Show all {d.fixtures.length} matches
          </button>
        )}
      </section>

      {d.quakes.length > 0 && (
        <section aria-labelledby="tq-h" className="mt-14 max-w-2xl">
          <h2 id="tq-h" className="display text-[26px]">
            Goals that moved {d.team.name}
          </h2>
          <p className="note mt-1">The goals this season that changed {d.team.name}'s chances the most, biggest first.</p>
          <ol className="mt-1 divide-y divide-line">
            {byImpact(d.quakes, d.team.id).map((q2) => (
              <li key={q2.id}>
                <QuakeLine q={q2} teams={teams} tiers={d.tiers} fixture={fixtures.get(q2.fixture)} focus={d.team.id} />
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}

/** Goals ordered by how far they moved one club's chances. */
function byImpact(quakes: Quake[], team: number): Quake[] {
  const size = (q: Quake) => {
    const d = q.deltas.find((x) => x.team === team);
    if (!d) return 0;
    return Object.keys(d.after).reduce((s, k) => s + Math.abs((d.after[k] ?? 0) - (d.before[k] ?? 0)), 0);
  };
  return [...quakes].sort((a, b) => size(b) - size(a));
}

function FixtureLine({
  f,
  me,
  teams,
  tiers,
  focus,
  base,
  round,
}: {
  f: Fixture;
  me: Team;
  teams: Map<number, Team>;
  tiers: Tier[];
  focus: Tier;
  base: string;
  round: string;
}) {
  const home = f.home === me.id;
  const opp = teams.get(home ? f.away : f.home);
  let result: "W" | "D" | "L" | null = null;
  let ours: [number, number] | null = null;
  if (f.score && f.status === "FINISHED") {
    ours = home ? f.score : [f.score[1], f.score[0]];
    result = ours[0] > ours[1] ? "W" : ours[0] === ours[1] ? "D" : "L";
  }
  const outcomes: [string, Outcome][] = [
    ["Win", home ? "home" : "away"],
    ["Draw", "draw"],
    ["Lose", home ? "away" : "home"],
  ];
  const when =
    f.status === "FINISHED"
      ? kickoff(f.utc).split(",")[0]
      : f.status === "LIVE"
        ? `Live, ${f.clock}`
        : f.status === "PENDING"
          ? "Awaiting result"
          : kickoff(f.utc);
  return (
    <li>
      <Link
        to={`${base}/match/${f.id}`}
        className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 px-2 py-3 hover:bg-surface-2 md:grid-cols-[6.5rem_minmax(0,1fr)_minmax(16rem,auto)]"
      >
        <span className="hidden text-[13px] text-ink-soft md:block">
          {round} {f.matchday}
        </span>
        <span className="min-w-0">
          <span className="flex items-center gap-2">
            <span className="w-6 text-[13px] text-ink-soft">{home ? "v" : "at"}</span>
            {opp && <Chip color={opp.color} size={11} />}
            <span className="truncate font-semibold">{opp?.name}</span>
          </span>
          <span className="ml-8 block text-[13px] text-ink-soft">{when}</span>
        </span>
        {result && ours ? (
          <span className="inline-flex items-center gap-2 justify-self-end">
            <span
              className={`inline-flex h-7 w-7 items-center justify-center rounded-md text-[14px] font-bold ${
                result === "W" ? "bg-good text-[var(--surface)]" : result === "L" ? "bg-bad text-[var(--surface)]" : "bg-surface-2 text-ink"
              }`}
              aria-label={result === "W" ? "Won" : result === "L" ? "Lost" : "Drew"}
            >
              {result}
            </span>
            <span className="score text-[22px]">
              {ours[0]}–{ours[1]}
            </span>
          </span>
        ) : f.given ? (
          <span className="col-span-2 grid grid-cols-3 gap-2 text-center md:col-span-1">
            {outcomes.map(([label, o]) => (
              <span key={label} className="rounded-md bg-surface-2 px-2 py-1">
                <span className="block text-[12px] text-ink-soft">If they {label.toLowerCase()}</span>
                <span className="font-semibold">{pct(colProb(f.given?.[o] as TierOdds | undefined, tiers, focus))}</span>
              </span>
            ))}
          </span>
        ) : null}
      </Link>
    </li>
  );
}

function HistoryChart({
  history,
  tiers,
  round,
}: {
  history: { label: string; odds: TierOdds | null }[];
  tiers: Tier[];
  round: string;
}) {
  const pts = history.filter((h) => h.odds);
  if (pts.length < 2) {
    return <p className="note mt-4">The chart fills in once a matchday has been played.</p>;
  }
  const W = 560;
  const H = 230;
  const padL = 48;
  const padB = 28;
  const padR = 14;
  const x = (i: number) => padL + (i / (pts.length - 1)) * (W - padL - padR);
  const y = (v: number) => 8 + (1 - v) * (H - padB - 8);
  // Stacked bands, best outcome on top.
  const layers = tiers.map((_, ti) => {
    const lower = (o: TierOdds) => tiers.slice(ti + 1).reduce((s, t) => s + (o[t.key] ?? 0), 0);
    const upper = (o: TierOdds) => lower(o) + (o[tiers[ti].key] ?? 0);
    const top = pts.map((p, i) => `${x(i)},${y(upper(p.odds!))}`);
    const bottom = pts.map((p, i) => `${x(i)},${y(lower(p.odds!))}`).reverse();
    return `M${top.join("L")}L${bottom.join("L")}Z`;
  });
  const step = Math.ceil(pts.length / 10);
  return (
    <figure className="mt-4">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Chances after each round">
        {layers.map((d, i) => (
          <path key={tiers[i].key} d={d} fill={tierColor(i, tiers.length)} />
        ))}
        {[0, 0.5, 1].map((v) => (
          <g key={v}>
            <line x1={padL} x2={W - padR} y1={y(v)} y2={y(v)} stroke="var(--bg)" strokeOpacity={0.6} />
            <text x={padL - 6} y={y(v) + 4} textAnchor="end" fontSize="15" fill="var(--ink-soft)">
              {v * 100}%
            </text>
          </g>
        ))}
        {pts.map((p, i) =>
          i % step === 0 || i === pts.length - 1 ? (
            <text key={p.label} x={x(i)} y={H - 8} textAnchor={i === 0 ? "start" : i === pts.length - 1 ? "end" : "middle"} fontSize="15" fill="var(--ink-soft)">
              {i === 0 ? "Start" : `${round === "Matchday" ? "MD" : "R"}${p.label.replace(/\D+/g, "")}`}
            </text>
          ) : null,
        )}
      </svg>
      <figcaption className="sr-only">
        {pts.map((p) => `${p.label}: ${tiers.map((t) => `${t.label} ${pct(p.odds![t.key])}`).join(", ")}`).join(". ")}
      </figcaption>
    </figure>
  );
}

function PositionChart({ positions, tiers }: { positions: number[]; tiers: Tier[] }) {
  if (positions.length === 0) {
    return <p className="note mt-4">Finishing positions appear after the next simulation run.</p>;
  }
  const max = Math.max(...positions, 0.0001);
  const W = 560;
  const H = 210;
  const bw = (W - 8) / positions.length;
  const tierOf = (pos: number) => tiers.findIndex((t) => pos >= t.from && pos <= t.to);
  const labels = [1, ...tiers.slice(0, -1).map((t) => t.to), positions.length];
  return (
    <figure className="mt-4">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Chance of each final position">
        <line x1={4} x2={W - 4} y1={H - 20} y2={H - 20} stroke="var(--line-strong)" />
        {positions.map((p, i) => {
          const h = (p / max) * (H - 34);
          return (
            <rect
              key={i}
              x={4 + i * bw + 1}
              y={H - 20 - h}
              width={Math.max(1, bw - 2)}
              height={Math.max(h, p > 0 ? 1.5 : 0)}
              rx={1.5}
              fill={tierColor(tierOf(i + 1), tiers.length)}
              stroke={tierOf(i + 1) === tiers.length - 1 ? "var(--line-strong)" : undefined}
            >
              <title>{`${ordinal(i + 1)}: ${pct(p, 1)}`}</title>
            </rect>
          );
        })}
        {[...new Set(labels)].map((pos) => (
          <text
            key={pos}
            x={pos === positions.length ? W - 2 : pos === 1 ? 2 : 4 + (pos - 0.5) * bw}
            y={H - 4}
            textAnchor={pos === positions.length ? "end" : pos === 1 ? "start" : "middle"}
            fontSize="15"
            fill="var(--ink-soft)"
          >
            {ordinal(pos)}
          </text>
        ))}
      </svg>
    </figure>
  );
}
