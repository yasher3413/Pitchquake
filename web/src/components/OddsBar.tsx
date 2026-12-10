import type { Tier, TierOdds } from "../api/types";
import { pct } from "../lib/format";

const TIER_VARS = ["var(--tier-0)", "var(--tier-1)", "var(--tier-2)"];
/** Five bands (a domestic league): brightness still runs best to worst, and
 * relegation carries a muted red-card tint. */
const FIVE = ["var(--tier-0)", "#b9c98f", "#6f9a88", "#2c3d36", "#7a3530"];

/** Text color that reads on a tier's fill: dark on the bright bands. */
export function tierInk(i: number, n = 3): string {
  const dark = n >= 5 ? i <= 2 : i <= 1;
  return dark ? "var(--night)" : "var(--ink)";
}

export function tierColor(i: number, n = 3): string {
  const set = n >= 5 ? FIVE : TIER_VARS;
  return set[Math.min(i, set.length - 1)];
}

/** One stacked bar per team: each tier's share of the simulations, best tier
 * from the left. Widths ease when odds change. */
export function OddsBar({
  odds,
  tiers,
  height = 8,
  className = "",
}: {
  odds: TierOdds | null | undefined;
  tiers: Tier[];
  height?: number;
  className?: string;
}) {
  const label = odds ? tiers.map((t) => `${t.label} ${pct(odds[t.key])}`).join(", ") : "No odds yet";
  return (
    <div
      role="img"
      aria-label={label}
      title={label}
      className={`flex w-full overflow-hidden rounded-[3px] bg-chalk ${className}`}
      style={{ height }}
    >
      {odds &&
        tiers.map((t, i) => (
          <div
            key={t.key}
            className="h-full transition-[width] duration-700 ease-out"
            style={{
              width: `${(odds[t.key] ?? 0) * 100}%`,
              background: tierColor(i, tiers.length),
              boxShadow: i > 0 ? "inset 1px 0 0 rgb(0 0 0 / 0.35)" : undefined,
            }}
          />
        ))}
    </div>
  );
}

export function TierKey({ tiers, className = "" }: { tiers: Tier[]; className?: string }) {
  return (
    <ul className={`flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-ink-soft ${className}`}>
      {tiers.map((t, i) => (
        <li key={t.key} className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2 w-4 rounded-[2px]" style={{ background: tierColor(i, tiers.length) }} />
          {t.label} <span className="opacity-70">({t.from} to {t.to})</span>
        </li>
      ))}
    </ul>
  );
}
