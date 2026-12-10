/** Colors for the two sides of one match. Team colors when they can be told
 * apart; otherwise the away side goes neutral, since many clubs share red. */
function rgb(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function distance(a: string, b: string): number {
  const x = rgb(a);
  const y = rgb(b);
  if (!x || !y) return 999;
  // Weighted RGB distance, close enough to perceived difference for this job.
  const [r1, g1, b1] = x;
  const [r2, g2, b2] = y;
  const rm = (r1 + r2) / 2;
  return Math.sqrt((2 + rm / 256) * (r1 - r2) ** 2 + 4 * (g1 - g2) ** 2 + (2 + (255 - rm) / 256) * (b1 - b2) ** 2);
}

/** True for near-white kits, which vanish on cream paper. */
function pale(hex: string): boolean {
  const x = rgb(hex);
  return !!x && x[0] > 225 && x[1] > 225 && x[2] > 225;
}

export function matchColors(home: string | undefined, away: string | undefined): [string, string] {
  let h = home ?? "var(--ink)";
  let a = away ?? "var(--ink-soft)";
  if (pale(h)) h = "var(--ink-soft)";
  if (pale(a)) a = "var(--ink-soft)";
  if (distance(h, a) < 140 || h === a) a = h === "var(--ink-soft)" ? "var(--ink)" : "var(--ink-soft)";
  return [h, a];
}
