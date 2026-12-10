import { createContext, useContext, type ReactNode } from "react";
import type { Tier, TierOdds } from "../api/types";

export interface LeagueCtx {
  key: string;
  /** Path prefix for this league's pages ("" for the Champions League). */
  base: string;
}

const Ctx = createContext<LeagueCtx>({ key: "ucl", base: "" });

export function LeagueProvider({ value, children }: { value: LeagueCtx; children: ReactNode }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useLeague(): LeagueCtx {
  return useContext(Ctx);
}

/** Probability of finishing anywhere in `col` (a run of whole tiers). */
export function colProb(odds: TierOdds | null | undefined, tiers: Tier[], col: { from: number; to: number }): number | null {
  if (!odds) return null;
  return tiers.filter((t) => t.from >= col.from && t.to <= col.to).reduce((s, t) => s + (odds[t.key] ?? 0), 0);
}

/** The two numbers a compact table shows. With league-defined columns (a
 * domestic league) the second one and the last; otherwise "top N" for the
 * first tier and for everything but the bottom tier. */
export function headlineCols(tiers: Tier[], columns: Tier[] | undefined): Tier[] {
  const own = columns && columns.length && columns.map((c) => c.key).join() !== tiers.map((t) => t.key).join();
  if (own && columns) return [columns[Math.min(1, columns.length - 1)], columns[columns.length - 1]];
  const last = tiers[tiers.length - 2] ?? tiers[0];
  return [
    { ...tiers[0], key: "c0", short: `Top ${tiers[0].to}`, from: 1 },
    { ...last, key: "c1", short: `Top ${last.to}`, from: 1, label: `${tiers[0].label} or ${last.label}` },
  ];
}

/** A column heading in plain words: "Top 8", "9 to 24", "Out". */
export function colTitle(c: Tier, tiers: Tier[]): string {
  const last = tiers[tiers.length - 1];
  if (c.from === 1 && c.to === 1) return c.short;
  if (c.from === 1) return `Top ${c.to}`;
  if (last && c.from === last.from && c.to === last.to) return c.short;
  return c.from === c.to ? `${c.from}${ordinalSuffix(c.from)}` : `${c.from} to ${c.to}`;
}

function ordinalSuffix(n: number): string {
  const v = n % 100;
  if (v >= 11 && v <= 13) return "th";
  return ["th", "st", "nd", "rd"][n % 10] ?? "th";
}

export function ordinal(n: number): string {
  return `${n}${ordinalSuffix(n)}`;
}

/** The outcome that is most in doubt for a team: the cumulative column
 * ("top 8", "top 24") whose chance is closest to a coin flip. This is the
 * number a fan of that team cares about this week. */
export function focusCol(odds: TierOdds | null | undefined, tiers: Tier[]): Tier {
  const cols: Tier[] = tiers.slice(0, -1).map((t) => ({ ...t, from: 1, key: `top${t.to}` }));
  if (!odds || cols.length === 0) return cols[0] ?? tiers[0];
  let best = cols[0];
  let gap = Infinity;
  for (const c of cols) {
    const g = Math.abs((colProb(odds, tiers, c) ?? 0) - 0.5);
    if (g < gap) {
      best = c;
      gap = g;
    }
  }
  return best;
}
