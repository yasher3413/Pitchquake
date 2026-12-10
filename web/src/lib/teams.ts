import type { Team } from "../api/types";

export function teamMap(teams: Team[] | undefined): Map<number, Team> {
  return new Map((teams ?? []).map((t) => [t.id, t]));
}
