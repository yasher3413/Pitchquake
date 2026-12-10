import type { Team } from "../api/types";
import { matchColors } from "../lib/colors";
import { clockLabel, pct } from "../lib/format";

/**
 * How one match's win, draw, and loss chances moved minute by minute, as
 * three stacked bands (home on top, away at the bottom). Goals are marked.
 */
export function WinChart({
  points,
  goals,
  home,
  away,
  duration,
  halfTime,
}: {
  points: { t: number; p: [number, number, number] }[];
  goals: { t: number; label: string; team: number }[];
  home: Team | undefined;
  away: Team | undefined;
  duration: number;
  halfTime: number;
}) {
  if (points.length < 2) return null;
  const [hc, ac] = matchColors(home?.color, away?.color);
  const Wd = 460;
  const H = 190;
  const padL = 38;
  const padR = 12;
  const padT = 10;
  const padB = 26;
  const x = (t: number) => padL + (t / duration) * (Wd - padL - padR);
  const y = (v: number) => padT + (1 - v) * (H - padT - padB);
  // Away band from 0 up, draw above it, home on top.
  const band = (lo: (p: [number, number, number]) => number, hi: (p: [number, number, number]) => number) => {
    const top = points.map((q) => `${x(q.t)},${y(hi(q.p))}`);
    const bottom = points.map((q) => `${x(q.t)},${y(lo(q.p))}`).reverse();
    return `M${top.join("L")}L${bottom.join("L")}Z`;
  };
  const last = points[points.length - 1].p;
  const ticks: [number, string][] = [
    [0, "0'"],
    [45, "HT"],
    [halfTime + 45, "90'"],
  ];
  const summary = `${home?.name} win chance went from ${pct(points[0].p[0])} to ${pct(last[0])}, draw from ${pct(points[0].p[1])} to ${pct(last[1])}, ${away?.name} win from ${pct(points[0].p[2])} to ${pct(last[2])}.`;
  return (
    <figure>
      <svg viewBox={`0 0 ${Wd} ${H}`} className="block w-full" role="img" aria-label={summary}>
        <path d={band(() => 0, (p) => p[2])} fill={ac} opacity={0.85} />
        <path d={band((p) => p[2], (p) => p[2] + p[1])} fill="var(--line-strong)" opacity={0.9} />
        <path d={band((p) => p[2] + p[1], () => 1)} fill={hc} opacity={0.85} />
        {[0, 0.5, 1].map((v) => (
          <g key={v}>
            <line x1={padL} x2={Wd - padR} y1={y(v)} y2={y(v)} stroke="var(--bg)" strokeOpacity={0.5} strokeDasharray={v === 0.5 ? "3 4" : undefined} />
            <text x={padL - 6} y={y(v) + 4} textAnchor="end" fontSize="13" fill="var(--ink-soft)">
              {v * 100}%
            </text>
          </g>
        ))}
        {goals.map((g, i) => (
          <g key={i}>
            <line x1={x(g.t)} x2={x(g.t)} y1={padT} y2={H - padB} stroke="var(--ink)" strokeWidth={1.5} />
            <circle cx={x(g.t)} cy={padT + 2} r={4.5} fill="#fff" stroke="var(--ink)" strokeWidth={1.5} />
          </g>
        ))}
        {ticks.map(([t, l]) => (
          <text key={l} x={x(t)} y={H - 8} textAnchor={t === 0 ? "start" : "middle"} fontSize="13" fill="var(--ink-soft)">
            {l}
          </text>
        ))}
      </svg>
      <figcaption className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-ink-soft">
        <Key color={hc} label={`${home?.name} win`} value={pct(last[0])} />
        <Key color="var(--line-strong)" label="Draw" value={pct(last[1])} />
        <Key color={ac} label={`${away?.name} win`} value={pct(last[2])} />
        <span>Lines mark goals ({goals.map((g) => g.label).join(", ") || "none"}). Values at {clockLabel(points[points.length - 1].t, halfTime)}.</span>
      </figcaption>
    </figure>
  );
}

function Key({ color, label, value }: { color: string; label: string; value: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="inline-block h-2.5 w-4 rounded-full" style={{ background: color }} />
      {label} <span className="font-semibold text-ink">{value}</span>
    </span>
  );
}
