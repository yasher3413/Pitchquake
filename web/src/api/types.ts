/** Types for the Pitchquake API (api/pitchquake/app.py). Odds are floats in [0, 1]. */

export type TierKey = string;
export type TierOdds = Record<TierKey, number>;

export interface Tier {
  key: TierKey;
  label: string;
  short: string;
  from: number;
  to: number;
}

export interface Team {
  id: number;
  code: string;
  name: string;
  full_name?: string;
  color: string;
  elo: number;
  coefficient: number;
}

export interface TableRow {
  team: number;
  rank: number;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  gd?: number;
  points: number;
  odds?: TierOdds | null;
  mean_points?: number | null;
}

export type Outcome = "home" | "draw" | "away";

export interface Stake {
  team: number;
  spread: number;
  given: Partial<Record<Outcome, TierOdds>>;
}

export type MatchStatus = "SCHEDULED" | "LIVE" | "FINISHED" | "PENDING";

export interface Fixture {
  id: number;
  matchday: number;
  utc: string;
  home: number;
  away: number;
  status: MatchStatus;
  score: [number, number] | null;
  clock: string | null;
  t: number | null;
  probs: [number, number, number] | null;
  stakes?: Stake[];
  given?: Partial<Record<Outcome, TierOdds>>;
}

export interface Overview {
  league: { key: string; name: string; season: string };
  tiers: Tier[];
  columns?: Tier[];
  teams: Team[];
  table: TableRow[];
  matchday: number;
  matchdays_played: number;
  matchdays_total: number;
  any_live: boolean;
  awaiting_results: boolean;
  next_kickoff: string | null;
  fixtures: Fixture[];
  updated_at: string | null;
  sims: number;
  stale: boolean;
  complete: boolean;
}

export interface Delta {
  team: number;
  before: TierOdds;
  after: TierOdds;
}

export interface Quake {
  id: string;
  fixture: number;
  team: number;
  t: number;
  label: string;
  scorer: string | null;
  own_goal: boolean;
  penalty: boolean;
  score: [number, number];
  magnitude: number;
  total_shift: number;
  win_before: [number, number, number];
  win_after: [number, number, number];
  deltas: Delta[];
  created_at?: string;
  matchday?: number;
  /** Live goals: false when the result arrived after full time, so the minute is not known. */
  minute_known?: boolean;
}

export interface TeamDetail {
  team: Team;
  tiers: Tier[];
  columns?: Tier[];
  row: TableRow;
  positions: number[];
  fixtures: Fixture[];
  /** Other matches this matchday, with this team's odds after each result. */
  elsewhere?: Fixture[];
  history: { label: string; matchday: number; odds: TierOdds | null }[];
  quakes: Quake[];
  teams: Team[];
}

export interface ReplayFrame {
  kind: "kickoff" | "tick" | "goal" | "ft";
  t: number;
  clock: string;
  quake: string | null;
  scores: Record<string, [number, number]>;
  odds: Record<string, TierOdds>;
  table: TableRow[];
  match_odds: Record<string, [number, number, number]>;
}

export interface ReplayMatch {
  id: number;
  utc?: string;
  home: number;
  away: number;
  final: [number, number];
  half_time: [number, number];
  uefa_report?: string | null;
}

export interface ReplayBundle {
  id: string;
  league: string;
  season: string;
  title: string;
  subtitle: string;
  kickoff_utc: string;
  sources: { what: string; name: string; url: string }[];
  sims: number;
  ratings_as_of: string | null;
  duration: number;
  half_time: number;
  tiers: Tier[];
  teams: Team[];
  matches: ReplayMatch[];
  quakes: Quake[];
  frames: ReplayFrame[];
}

export interface ReplaySummary {
  id: string;
  league: string;
  season: string;
  title: string;
  subtitle: string;
  kickoff_utc: string;
  goals: number;
  matches: number;
}

export interface QuakeResponse {
  quake: Quake;
  context: {
    tiers: Tier[];
    fixture: { home: number; away: number } | null;
    title: string;
    mode: "live" | "replay";
    replay?: string;
  };
  teams: Team[];
}

/** /api/{league}/matches/{id}: a fixture with every team's odds after each result. */
export interface MatchDetail extends Omit<Fixture, "given"> {
  given: Partial<Record<Outcome, Record<string, TierOdds>>>;
}
