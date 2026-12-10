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
