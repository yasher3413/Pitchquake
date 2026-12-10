import { pct, pp } from "../lib/format";
import { Tri } from "./Tri";

/** A change in a club's chances, always a chance that is good when it rises,
 * so the triangle, the sign, and the color all agree. */
export function Change({
  change,
  className = "",
  size = 7,
  digits = 1,
}: {
  change: number;
  className?: string;
  size?: number;
  digits?: number;
}) {
  const good = change >= 0;
  return (
    <span className={`inline-flex shrink-0 items-center gap-0.5 font-semibold ${good ? "good" : "bad"} ${className}`}>
      <Tri up={good} size={size} />
      <span className="sr-only">{good ? "up" : "down"} </span>
      {pp(change, digits)}
    </span>
  );
}

/** "top 8 chance now 96%". */
export function chanceNow(label: string, now: number): string {
  return `${label} chance now ${pct(now)}`;
}
