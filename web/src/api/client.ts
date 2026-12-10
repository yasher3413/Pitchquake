import { useQuery } from "@tanstack/react-query";
import type {
  MatchDetail,
  Overview,
  Quake,
  QuakeResponse,
  ReplayBundle,
  ReplaySummary,
  TeamDetail,
} from "./types";

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function getJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  let resp: Response;
  try {
    resp = await fetch(path, { signal, headers: { Accept: "application/json" } });
  } catch (err) {
    if ((err as Error).name === "AbortError") throw err;
    throw new ApiError(0, "Could not reach Pitchquake. Check your connection and try again.");
  }
  if (!resp.ok) {
    let detail = `The server answered ${resp.status}.`;
    try {
      const body = await resp.json();
      if (typeof body?.detail === "string") detail = body.detail;
    } catch {
      /* not JSON */
    }
    throw new ApiError(resp.status, detail);
  }
  return (await resp.json()) as T;
}

const retry = (count: number, err: unknown) =>
  !(err instanceof ApiError && [404, 501].includes(err.status)) && count < 2;

export function useOverview(league = "ucl") {
  return useQuery({
    queryKey: ["overview", league],
    queryFn: ({ signal }) => getJson<Overview>(`/api/${league}/overview`, signal),
    // Fast while a match is on, slow otherwise.
    refetchInterval: (q) => (q.state.data?.any_live ? 15_000 : 120_000),
    retry,
  });
}

export function useLiveQuakes(enabled: boolean, league = "ucl") {
  return useQuery({
    queryKey: ["quakes", league],
    queryFn: ({ signal }) => getJson<{ quakes: Quake[] }>(`/api/${league}/quakes?limit=100`, signal),
    refetchInterval: enabled ? 15_000 : false,
    retry,
  });
}

export function useTeam(code: string, league = "ucl") {
  return useQuery({
    queryKey: ["team", league, code],
    queryFn: ({ signal }) =>
      getJson<TeamDetail>(`/api/${league}/teams/${encodeURIComponent(code)}`, signal),
    retry,
  });
}

export function useReplays() {
  return useQuery({
    queryKey: ["replays"],
    queryFn: ({ signal }) => getJson<ReplaySummary[]>("/api/replays", signal),
    staleTime: Infinity,
    retry,
  });
}

export function useReplay(id: string) {
  return useQuery({
    queryKey: ["replay", id],
    queryFn: ({ signal }) => getJson<ReplayBundle>(`/api/replays/${encodeURIComponent(id)}`, signal),
    staleTime: Infinity,
    retry,
  });
}

export function useQuake(id: string) {
  return useQuery({
    queryKey: ["quake", id],
    queryFn: ({ signal }) => getJson<QuakeResponse>(`/api/quakes/${encodeURIComponent(id)}`, signal),
    staleTime: Infinity,
    retry,
  });
}

export function useMatch(id: string, league = "ucl", live = false) {
  return useQuery({
    queryKey: ["match", league, id],
    queryFn: ({ signal }) => getJson<MatchDetail>(`/api/${league}/matches/${encodeURIComponent(id)}`, signal),
    refetchInterval: live ? 15_000 : false,
    retry,
  });
}
