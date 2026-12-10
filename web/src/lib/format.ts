/** Formatting helpers. Odds arrive as floats in [0, 1]. */

export const MINUS = "−";

/** 0.4567 -> "46%". Tiny but nonzero odds never read as a flat 0 or 100. */
export function pct(p: number | null | undefined, digits = 0): string {
  if (p == null || Number.isNaN(p)) return "";
  const v = p * 100;
  const lo = 0.5 / 10 ** digits;
  if (v > 0 && v < lo) return `<${lo}%`;
  if (v < 100 && v > 100 - lo) return `>${100 - lo}%`;
  return `${v.toFixed(digits)}%`;
}

/** A change in percentage points with a real minus sign: +0.023 -> "+2.3". */
export function pp(delta: number, digits = 1): string {
  const v = Number((delta * 100).toFixed(digits));
  if (v === 0) return (0).toFixed(digits);
  return `${v > 0 ? "+" : MINUS}${Math.abs(v).toFixed(digits)}`;
}

export function direction(delta: number, threshold = 0.0005): "up" | "down" | "flat" {
  if (delta > threshold) return "up";
  if (delta < -threshold) return "down";
  return "flat";
}


export function magnitude(m: number): string {
  return m < 0.05 ? "<0.1" : m.toFixed(1);
}

/** Dates the way European fans write them, in the viewer's time zone. */
const LOCALE = "en-GB";

/** "Tue 27 Jan, 21:00". */
export function kickoff(utc: string): string {
  const d = new Date(utc);
  if (Number.isNaN(d.getTime())) return "";
  const day = d.toLocaleDateString(LOCALE, { weekday: "short", day: "numeric", month: "short" });
  return `${day}, ${timeOf(utc)}`;
}

/** "21:00". */
export function timeOf(utc: string): string {
  const d = new Date(utc);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString(LOCALE, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
}

/** "Tuesday 27 January". */
export function dayOf(utc: string): string {
  const d = new Date(utc);
  return d.toLocaleDateString(LOCALE, { weekday: "long", day: "numeric", month: "long" });
}

/** "28 January 2026". */
export function shortDate(utc: string): string {
  const d = new Date(utc);
  return d.toLocaleDateString(LOCALE, { day: "numeric", month: "long", year: "numeric" });
}

/** Timeline minute t (see api clock.py) as a match clock. */
export function clockLabel(t: number, halfTime = 48): string {
  if (t <= 0) return "0'";
  if (t <= 45) return `${Math.floor(t)}'`;
  if (t < halfTime) return `45+${Math.floor(t - 45)}'`;
  const m = 45 + (t - halfTime);
  return m <= 90 ? `${Math.floor(m)}'` : `90+${Math.floor(m - 90)}'`;
}

/** For tier odds, the change that matters most for a team, and whether it is good news. */
export function keyChange(
  before: Record<string, number>,
  after: Record<string, number>,
  tierKeys: string[],
): { key: string; change: number; good: boolean } {
  let best = tierKeys[0];
  let size = -1;
  for (const k of tierKeys) {
    const c = Math.abs((after[k] ?? 0) - (before[k] ?? 0));
    if (c > size) {
      size = c;
      best = k;
    }
  }
  const change = (after[best] ?? 0) - (before[best] ?? 0);
  const worst = tierKeys[tierKeys.length - 1];
  return { key: best, change, good: best === worst ? change < 0 : change > 0 };
}

/** Probability a team finishes in the top tiers (everything but the last). */
export function survive(odds: Record<string, number> | null | undefined, tierKeys: string[]): number {
  if (!odds) return 0;
  return tierKeys.slice(0, -1).reduce((s, k) => s + (odds[k] ?? 0), 0);
}

/** When a goal went in, as honestly as the data allows: the real minute for a
 * replay, "about 63'" for a live estimate, the matchday when no minute is known. */
export function goalWhen(q: { label: string; scorer: string | null; minute_known?: boolean; matchday?: number }): string {
  if (q.scorer) return q.label;
  if (q.minute_known === false) return q.matchday ? `Matchday ${q.matchday}` : "";
  return `about ${q.label}`;
}

/**
 * A club's move as a change in a chance that is always good when it rises:
 * "top 8", "top 24" (staying in), "title", "top 4", or survival. Of the
 * cumulative chances, the one that moved most is reported.
 */
export function cumChange(
  before: Record<string, number>,
  after: Record<string, number>,
  tiers: { key: string; from: number; to: number; short: string }[],
): { to: number; label: string; change: number; good: boolean; now: number } {
  let best = { to: tiers[0]?.to ?? 1, label: "", change: 0, good: true, now: 0 };
  let size = -1;
  let accB = 0;
  let accA = 0;
  tiers.slice(0, -1).forEach((t, i) => {
    accB += before[t.key] ?? 0;
    accA += after[t.key] ?? 0;
    const change = accA - accB;
    if (Math.abs(change) > size + 1e-9) {
      size = Math.abs(change);
      const survive = i === tiers.length - 2 && tiers.length >= 5;
      const label = survive ? "survival" : t.to === 1 ? "title" : `top ${t.to}`;
      best = { to: t.to, label, change, good: change >= 0, now: accA };
    }
  });
  return best;
}
