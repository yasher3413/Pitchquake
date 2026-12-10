import { Link, useParams } from "react-router";
import { Tri } from "../components/Tri";
import { useQuake } from "../api/client";
import { ErrorState, Loading } from "../components/PageState";
import { ShareBar } from "../components/ShareBar";
import { Chip } from "../components/TeamChip";
import { direction, keyChange, magnitude, pct, pp } from "../lib/format";
import { colTitle } from "../lib/league";
import { teamMap } from "../lib/teams";
import { usePageTitle } from "../lib/usePageTitle";

/** One goal, its magnitude, a shareable card, and every club it moved. */
export function QuakePage() {
  const { id = "" } = useParams();
  const q = useQuake(id);
  usePageTitle(q.data ? `${q.data.quake.scorer ?? "Goal"} ${q.data.quake.label}` : "Quake");
  if (q.isPending) return <Loading label="Loading the goal" />;
  if (q.isError) return <ErrorState error={q.error} retry={() => q.refetch()} />;
  const { quake: k, context: ctx } = q.data;
  const teams = teamMap(q.data.teams);
  const keys = ctx.tiers.map((t) => t.key);
  const home = ctx.fixture ? teams.get(ctx.fixture.home) : undefined;
  const away = ctx.fixture ? teams.get(ctx.fixture.away) : undefined;
  const scorer = teams.get(k.team);
  const movers = k.deltas
    .map((d) => ({ d, c: keyChange(d.before, d.after, keys) }))
    .filter((x) => direction(x.c.change) !== "flat");
  const side = ctx.fixture && k.team === ctx.fixture.home ? 0 : 2;
  const top = movers[0];
  const shareText = `${k.scorer ?? "Goal"} ${k.label} for ${scorer?.name}: a magnitude ${magnitude(k.magnitude)} quake. ${
    top ? `${teams.get(top.d.team)?.name} ${pp(top.c.change)} points.` : ""
  }`;
  const matchHref =
    ctx.mode === "replay" && ctx.replay
      ? `/replay/${ctx.replay}/match/${k.fixture}?t=${Math.max(0, k.t)}`
      : `/match/${k.fixture}`;

  return (
    <div className="mx-auto max-w-6xl px-4 pt-6 md:px-6 md:pt-9">
      <p className="text-[14px] text-ink-soft">
        {ctx.title}.{" "}
        {ctx.mode === "replay" && ctx.replay && (
          <Link className="link" to={`/replay/${ctx.replay}?t=${Math.max(0, k.t - 0.6)}`}>
            Watch it in the replay
          </Link>
        )}
      </p>
      <div className="mt-3 grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div>
          <h1 className="display text-[38px] md:text-[54px]">
            {k.label} {k.scorer ?? "Goal"}
            {k.own_goal ? " (own goal)" : k.penalty ? " (penalty)" : ""}
          </h1>
          {home && away && (
            <p className="mt-1 text-[18px]">
              <Link to={matchHref} className="hover:underline">
                {home.name} {k.score[0]}–{k.score[1]} {away.name}
              </Link>
            </p>
          )}
          <div className="mt-6 flex items-end gap-4">
            <span className="score text-[104px] md:text-[128px]">{magnitude(k.magnitude)}</span>
            <span className="pb-2 text-[15px] leading-snug text-ink-soft">
              magnitude, out of 10.
              <br />
              {k.total_shift.toFixed(0)} percentage points of chances moved, across all {teams.size} clubs.
            </span>
          </div>
          <p className="mt-4 text-[16px]">
            {scorer?.name}'s chance of winning the match went from {pct(k.win_before[side])} to {pct(k.win_after[side])}.
            {top && (
              <>
                {" "}
                The club it moved most was {teams.get(top.d.team)?.name}: {colTitle(ctx.tiers.find((t) => t.key === top.c.key)!, ctx.tiers).toLowerCase()}{" "}
                chance {pct(top.d.before[top.c.key])} before, {pct(top.d.after[top.c.key])} after.
              </>
            )}
          </p>
          <div className="mt-6">
            <ShareBar id={k.id} text={shareText} />
          </div>
        </div>
        <img
          src={`/api/cards/${k.id}.png?format=og&m=${k.magnitude}`}
          alt={`Share card: ${shareText}`}
          width={1200}
          height={630}
          className="w-full rounded-[var(--radius)] border border-line shadow-[var(--shadow)]"
        />
      </div>

      <section aria-labelledby="sw-h" className="mt-14 max-w-4xl">
        <h2 id="sw-h" className="display text-[28px]">
          Every club it moved
        </h2>
        <p className="note mt-1">Each club's chances just before and just after the goal. Blue is good news for that club, red is bad.</p>
        {movers.length === 0 ? (
          <p className="note mt-3">No club's chances moved by 0.1 points: both sides' fates were already settled.</p>
        ) : (
          <div className="-mx-2 mt-3 overflow-x-auto">
            <table className="w-full min-w-[22rem] text-[15px]">
              <thead>
                <tr className="border-b border-line-strong text-[13px] text-ink-soft">
                  <th className="px-2 py-2 text-left font-medium">Club</th>
                  {ctx.tiers.map((t) => (
                    <th key={t.key} className="hidden px-2 text-right font-medium sm:table-cell">
                      {colTitle(t, ctx.tiers)}
                    </th>
                  ))}
                  <th className="px-2 text-right font-medium sm:hidden">Biggest move</th>
                  <th className="px-2 text-right font-medium">Change</th>
                </tr>
              </thead>
              <tbody>
                {movers.map(({ d, c }) => {
                  const t = teams.get(d.team);
                  return (
                    <tr key={d.team} className="border-b border-line/70">
                      <td className="px-2 py-2">
                        <Link to={`/team/${t?.code}`} className="inline-flex items-center gap-2 hover:underline">
                          {t && <Chip color={t.color} size={10} />}
                          {t?.name}
                        </Link>
                      </td>
                      <td className="px-2 text-right text-[14px] sm:hidden">
                        {colTitle(ctx.tiers.find((x) => x.key === c.key)!, ctx.tiers)} {pct(d.before[c.key])} to {pct(d.after[c.key])}
                      </td>
                      {ctx.tiers.map((tier) => (
                        <td key={tier.key} className="hidden px-2 text-right text-[14px] sm:table-cell">
                          <span className="text-ink-soft">{pct(d.before[tier.key])} to</span> {pct(d.after[tier.key])}
                        </td>
                      ))}
                      <td className={`px-2 text-right font-semibold ${c.good ? "good" : "bad"}`}>
                        <span className="inline-flex items-center gap-1">
                          <Tri up={c.change > 0} size={8} /> {pp(c.change)}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
