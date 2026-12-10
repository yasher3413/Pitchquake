import { useCallback, useRef } from "react";
import type { Quake, Team } from "../api/types";
import { clockLabel, magnitude } from "../lib/format";

/** The night as a seismograph: one spike per goal, height by magnitude.
 * Doubles as the replay scrubber (drag, click, or use the arrow keys). */
export function Seismo({
  quakes,
  teams,
  t,
  duration,
  halfTime,
  onSeek,
  height = 72,
}: {
  quakes: Quake[];
  teams: Map<number, Team>;
  t: number;
  duration: number;
  halfTime: number;
  onSeek?: (t: number) => void;
  height?: number;
}) {
  const ref = useRef<SVGSVGElement>(null);
  const dragging = useRef(false);
  const W = 1000;
  const H = height;
  const base = H - 16;
  const x = (v: number) => (v / Math.max(duration, 1)) * W;

  const seekFromEvent = useCallback(
    (clientX: number) => {
      const el = ref.current;
      if (!el || !onSeek) return;
      const r = el.getBoundingClientRect();
      onSeek(((clientX - r.left) / r.width) * duration);
    },
    [duration, onSeek],
  );

  const onKey = (e: React.KeyboardEvent) => {
    if (!onSeek) return;
    const step = e.shiftKey ? 5 : 1;
    if (e.key === "ArrowRight") onSeek(t + step);
    else if (e.key === "ArrowLeft") onSeek(t - step);
    else if (e.key === "Home") onSeek(0);
    else if (e.key === "End") onSeek(duration);
    else return;
    e.preventDefault();
  };

  const minuteTicks = [0, 15, 30, 45, 60, 75, 90];
  return (
    <svg
      ref={ref}
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="none"
      className={`block w-full touch-none select-none ${onSeek ? "cursor-pointer" : ""}`}
      style={{ height }}
      role={onSeek ? "slider" : "img"}
      tabIndex={onSeek ? 0 : -1}
      aria-label="Match timeline: one spike per goal, taller for bigger quakes"
      aria-valuemin={0}
      aria-valuemax={Math.round(duration)}
      aria-valuenow={Math.round(t)}
      aria-valuetext={clockLabel(t, halfTime)}
      onKeyDown={onKey}
      onPointerDown={(e) => {
        if (!onSeek) return;
        dragging.current = true;
        (e.target as Element).setPointerCapture?.(e.pointerId);
        seekFromEvent(e.clientX);
      }}
      onPointerMove={(e) => dragging.current && seekFromEvent(e.clientX)}
      onPointerUp={() => (dragging.current = false)}
      onPointerCancel={() => (dragging.current = false)}
    >
      {/* Baseline trace, brighter where the clock has passed. */}
      <line x1={0} x2={W} y1={base} y2={base} stroke="var(--line-strong)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
      <line x1={0} x2={x(t)} y1={base} y2={base} stroke="var(--ink-soft)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
      {/* Half time. */}
      <rect x={x(45)} width={Math.max(1, x(halfTime) - x(45))} y={4} height={base - 4} fill="var(--line)" opacity={0.6} />
      {minuteTicks.map((m) => {
        const tt = m <= 45 ? m : halfTime + (m - 45);
        return (
          <g key={m}>
            <line x1={x(tt)} x2={x(tt)} y1={base} y2={base + 4} stroke="var(--line-strong)" vectorEffect="non-scaling-stroke" />
          </g>
        );
      })}
      {quakes.map((q) => {
        const played = q.t <= t;
        const hgt = Math.max(3, (q.magnitude / 10) * (base - 6));
        const color = q.magnitude >= 5 ? "var(--gold)" : "var(--ink-soft)";
        return (
          <g key={q.id}>
            <title>
              {`${q.label} ${q.scorer ?? "Goal"} (${teams.get(q.team)?.name ?? ""}), magnitude ${magnitude(q.magnitude)}`}
            </title>
            <line
              x1={x(q.t)}
              x2={x(q.t)}
              y1={base}
              y2={base - hgt}
              stroke={color}
              strokeOpacity={played ? 1 : 0.28}
              strokeWidth={q.magnitude >= 5 ? 3 : 2}
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          </g>
        );
      })}
      {/* Playhead. */}
      <line x1={x(t)} x2={x(t)} y1={0} y2={base + 6} stroke="var(--accent)" strokeWidth={2.5} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** Minute labels under the strip, in HTML so they never stretch. */
export function SeismoAxis({ duration, halfTime }: { duration: number; halfTime: number }) {
  const ticks: [number, string][] = [
    [0, "0'"],
    [15, "15'"],
    [30, "30'"],
    [45, "HT"],
    [halfTime + 15, "60'"],
    [halfTime + 30, "75'"],
    [halfTime + 45, "90'"],
  ];
  return (
    <div className="relative h-4 text-[10px] text-ink-soft" aria-hidden>
      {ticks.map(([tt, label]) => (
        <span key={label} className="absolute -translate-x-1/2" style={{ left: `${(tt / duration) * 100}%` }}>
          {label}
        </span>
      ))}
    </div>
  );
}
