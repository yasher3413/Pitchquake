import type { Tier, TierOdds } from "../api/types";
import { pct } from "../lib/format";

const THREE = ["var(--tier-0)", "var(--tier-1)", "var(--tier-2)"];
const THREE_INK = ["var(--tier-ink-0)", "var(--tier-ink-1)", "var(--tier-ink-2)"];
/** Five bands (a domestic league): title, Europe, fifth place, mid-table, relegation. */
const FIVE = ["var(--band-title)", "var(--band-europe)", "var(--band-fifth)", "var(--band-mid)", "var(--band-down)"];
const FIVE_INK = ["var(--tier-ink-0)", "var(--tier-ink-0)", "var(--tier-ink-1)", "var(--tier-ink-2)", "#ffffff"];

export function tierColor(i: number, n = 3): string {
  const set = n >= 5 ? FIVE : THREE;
  return set[Math.max(0, Math.min(i, set.length - 1))];
}

/** Text color that reads on a tier's fill. */
export function tierInk(i: number, n = 3): string {
  const set = n >= 5 ? FIVE_INK : THREE_INK;
  return set[Math.max(0, Math.min(i, set.length - 1))];
}

/** One stacked bar per team: each outcome's share of the simulations, best
 * outcome from the left. Widths ease when odds change. */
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
      className={`flex w-full gap-px overflow-hidden rounded-full bg-[var(--line)] ${className}`}
      style={{ height }}
    >
      {odds &&
        tiers.map((t, i) => {
          const w = (odds[t.key] ?? 0) * 100;
          return w > 0 ? (
            <div
              key={t.key}
              className="h-full transition-[width] duration-700 ease-out"
              style={{ width: `${w}%`, background: tierColor(i, tiers.length) }}
            />
          ) : null;
        })}
    </div>
  );
}

export function TierKey({ tiers, className = "" }: { tiers: Tier[]; className?: string }) {
  return (
    <ul className={`flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[13px] text-ink-soft ${className}`}>
      {tiers.map((t, i) => (
        <li key={t.key} className="inline-flex items-center gap-2">
          <span
            className="inline-block h-2.5 w-4 rounded-full"
            style={{ background: tierColor(i, tiers.length), boxShadow: "inset 0 0 0 1px rgb(0 0 0 / 0.08)" }}
          />
          <span>
            <span className="text-ink">{t.label}</span>{" "}
            {t.from === t.to ? `(${t.from})` : `(${t.from} to ${t.to})`}
          </span>
        </li>
      ))}
    </ul>
  );
}
