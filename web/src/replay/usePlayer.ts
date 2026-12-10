import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReplayBundle, ReplayFrame } from "../api/types";

export const SPEEDS = [1, 10, 30, 60, 120] as const;
export type Speed = (typeof SPEEDS)[number];

/** Index of the last frame at or before t (frames are sorted by t). */
export function frameAt(frames: ReplayFrame[], t: number): number {
  let lo = 0;
  let hi = frames.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (frames[mid].t <= t) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/** Plays a replay bundle on the client. Speed is a multiple of real time:
 * at 60x one match minute passes every second. */
export function usePlayer(bundle: ReplayBundle | undefined, startAt = 0) {
  const [t, setT] = useState(startAt);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<Speed>(60);
  const raf = useRef<number | null>(null);
  const last = useRef<number | null>(null);
  const duration = bundle?.duration ?? 0;

  useEffect(() => {
    if (!playing || !bundle) return;
    const step = (now: number) => {
      const prev = last.current ?? now;
      last.current = now;
      // Cap a frame's step so a backgrounded tab does not jump ahead.
      const dt = Math.min(0.25, (now - prev) / 1000);
      setT((cur) => {
        const next = cur + (dt * speed) / 60;
        if (next >= duration) {
          setPlaying(false);
          return duration;
        }
        return next;
      });
      raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
    return () => {
      if (raf.current) cancelAnimationFrame(raf.current);
      raf.current = null;
      last.current = null;
    };
  }, [playing, speed, bundle, duration]);

  const goals = useMemo(() => bundle?.quakes.map((q) => q.t) ?? [], [bundle]);

  const seek = useCallback((to: number) => setT(Math.max(0, Math.min(duration, to))), [duration]);
  const toggle = useCallback(() => {
    setPlaying((p) => {
      if (!p && t >= duration) setT(0);
      return !p;
    });
  }, [t, duration]);
  /** Land just before the next goal and play, so its quake plays out. */
  const nextGoal = useCallback(() => {
    // The next goal whose landing point (0.6 before it) is still ahead.
    const g = goals.find((x) => x - 0.6 > t + 0.01);
    if (g === undefined) return;
    setT(Math.max(0, g - 0.6));
    setPlaying(true);
  }, [goals, t]);
  const prevGoal = useCallback(() => {
    const before = goals.filter((x) => x < t - 1);
    const g = before[before.length - 1];
    setT(g === undefined ? 0 : Math.max(0, g - 0.6));
  }, [goals, t]);

  const index = bundle ? frameAt(bundle.frames, t) : 0;
  const frame = bundle?.frames[index];
  return { t, setT: seek, playing, setPlaying, toggle, speed, setSpeed, frame, index, nextGoal, prevGoal, duration };
}
