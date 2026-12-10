import { Link, useParams } from "react-router";
import { Tri } from "../components/Tri";
import { useQuake } from "../api/client";
import { ErrorState, Loading } from "../components/PageState";
import { ShareBar } from "../components/ShareBar";
import { Chip } from "../components/TeamChip";
import { direction, keyChange, magnitude, pct, pp } from "../lib/format";
import { teamMap } from "../lib/teams";
import { usePageTitle } from "../lib/usePageTitle";

export function QuakePage() {
  const { id = "" } = useParams();
  const q = useQuake(id);
  usePageTitle(q.data ? `${q.data.quake.scorer ?? "Goal"} ${q.data.quake.label}` : "Quake");
  if (q.isPending) return <Loading label="Loading the quake" />;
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
  const shareText = `${k.scorer ?? "Goal"} ${k.label} for ${scorer?.name}: a magnitude ${magnitude(k.magnitude)} quake. ${
    movers[0] ? `${teams.get(movers[0].d.team)?.name} ${pp(movers[0].c.change)} pts.` : ""
  }`;

  return (
    <div className="mx-auto max-w-6xl px-4 pt-6 md:px-6 md:pt-10">
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div>
          <h1 className="display text-[44px] leading-[0.95] md:text-[64px]">
            <span className="text-amber">{k.label}</span> {k.scorer ?? "Goal"}
            {k.own_goal ? " (own goal)" : k.penalty ? " (pen.)" : ""}
          </h1>
          {home && away && (
            <p className="mt-2 text-[18px] text-ink-soft">
              {home.name} {k.score[0]}
              {"–"}
              {k.score[1]} {away.name}
            </p>
          )}
          <p className="mt-1 text-[14px] text-ink-soft">
            {ctx.title}.
            {ctx.mode === "replay" && ctx.replay && (
              <>
                {" "}
                <Link className="text-amber underline" to={`/replay/${ctx.replay}?t=${Math.max(0, k.t - 0.6)}`}>
                  Watch it in the replay
                </Link>
              </>
            )}
          </p>
          <div className="mt-6 flex items-end gap-4">
            <span className="display text-[96px] leading-[0.8] text-amber md:text-[120px]">{magnitude(k.magnitude)}</span>
            <span className="pb-1 text-[14px] text-ink-soft">
              magnitude
              <br />
              {k.total_shift.toFixed(0)} points of odds moved across {ctx.tiers.length} outcomes and 36 teams
            </span>
          </div>
          <p className="mt-4 text-[14px] text-ink-soft">
            {scorer?.name}'s chance of winning the match: {pct(k.win_before[side])} before, {pct(k.win_after[side])} after.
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
          className="w-full rounded-[var(--radius)] border border-chalk"
        />
      </div>

      <section aria-labelledby="sw-h" className="mt-12 max-w-3xl">
        <h2 id="sw-h" className="display text-[28px]">
          Every team it moved
        </h2>
        {movers.length === 0 ? (
          <p className="mt-2 text-ink-soft">No team's odds moved by 0.1 points: both sides' fates were already settled.</p>
        ) : (
          <table className="mt-2 w-full text-[14px] tabular-nums">
            <thead>
              <tr className="text-[12px] text-ink-soft">
                <th className="py-1 text-left font-normal">Team</th>
                {ctx.tiers.map((t) => (
                  <th key={t.key} className="hidden text-right font-normal sm:table-cell">
                    {t.short}
                  </th>
                ))}
                <th className="text-right font-normal sm:hidden">Biggest move</th>
                <th className="text-right font-normal">Change</th>
              </tr>
            </thead>
            <tbody>
              {movers.map(({ d, c }) => {
                const t = teams.get(d.team);
                return (
                  <tr key={d.team} className="border-t border-chalk">
                    <td className="py-1.5">
                      <Link to={`/team/${t?.code}`} className="inline-flex items-center gap-2 hover:text-amber">
                        {t && <Chip color={t.color} size={9} />}
                        <span className="display text-[17px]">{t?.code}</span>
                        <span className="hidden text-[13px] text-ink-soft sm:inline">{t?.name}</span>
                      </Link>
                    </td>
                    <td className="text-right text-[13px] sm:hidden">
                      {ctx.tiers.find((x) => x.key === c.key)?.short} {pct(d.before[c.key])} to {pct(d.after[c.key])}
                    </td>
                    {ctx.tiers.map((tier) => (
                      <td key={tier.key} className="hidden text-right text-[13px] sm:table-cell">
                        <span className="text-ink-soft">{pct(d.before[tier.key])}</span> to {pct(d.after[tier.key])}
                      </td>
                    ))}
                    <td className={`text-right font-semibold ${c.good ? "up" : "down"}`}>
                      <span className="inline-flex items-center gap-1">
                        <Tri up={c.change > 0} size={8} /> {pp(c.change)}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
