import type { Tier } from "../api/types";
import { pct, pp } from "../lib/format";
import { Tri } from "./Tri";

/** A change in a club's chances, always read as better or worse for that
 * club: the triangle, the sign, and the color all agree. A rise in the chance
 * of going out is worse, so it shows as a red, downward, negative change. */
export function Change({
  change,
  good,
  className = "",
  size = 7,
  digits = 1,
}: {
  change: number;
  good: boolean;
  className?: string;
  size?: number;
  digits?: number;
}) {
  const v = Math.abs(change);
  return (
    <span className={`inline-flex shrink-0 items-center gap-0.5 font-semibold ${good ? "good" : "bad"} ${className}`}>
      <Tri up={good} size={size} />
      <span className="sr-only">{good ? "better by" : "worse by"} </span>
      {pp(good ? v : -v, digits)}
    </span>
  );
}

/** "now 62% likely out", "top 8 chance now 96%": the outcome in words. */
export function outcomeNow(tier: Tier | undefined, tiers: Tier[], after: number): string {
  if (!tier) return "";
  const last = tiers[tiers.length - 1];
  if (tier === last || (tier.from === last.from && tier.to === last.to)) {
    return `now ${pct(after)} likely ${tier.short.toLowerCase() === "down" ? "relegated" : "out"}`;
  }
  if (tier.from === 1) return tier.to === 1 ? `title chance now ${pct(after)}` : `top ${tier.to} chance now ${pct(after)}`;
  return `${tier.from} to ${tier.to} chance now ${pct(after)}`;
}
