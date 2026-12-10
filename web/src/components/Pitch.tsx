import type { Team } from "../api/types";

export interface PitchGoal {
  id: string;
  /** The team credited with the goal. */
  team: number;
  label: string;
  scorer: string | null;
  ownGoal?: boolean;
  penalty?: boolean;
}

// FIFA pitch in decimetres (105 m by 68 m), with room for the nets.
const L = 1050;
const W = 680;
const PAD = 40;

/** Draws in pitch coordinates (x along the length, y across), rotated so the
 * home side defends the left (wide) or the bottom (upright). */
function useMap(upright: boolean) {
  const vw = upright ? W + PAD * 2 : L + PAD * 2;
  const vh = upright ? L + PAD * 2 : W + PAD * 2;
  const at = (x: number, y: number): [number, number] => (upright ? [PAD + y, PAD + (L - x)] : [PAD + x, PAD + y]);
  return { vw, vh, at };
}

/**
 * A football pitch for one match: each team's name painted in its own half,
 * the score in the centre circle, and every goal as a ball in the net it went
 * into, labeled with the minute and scorer. Goal positions on the pitch are
 * not recorded, so nothing is placed where a shot came from.
 */
export function Pitch({
  home,
  away,
  score,
  status,
  goals,
  upright = false,
  unlabeled = [0, 0],
}: {
  home: Team | undefined;
  away: Team | undefined;
  score: [number, number] | null;
  /** Under the score: "Full time", "63'", "Kickoff 21:00". */
  status: string;
  goals: PitchGoal[];
  upright?: boolean;
  /** Goals known only from the score (no minute or scorer), per side. */
  unlabeled?: [number, number];
}) {
  const { vw, vh, at } = useMap(upright);
  const homeId = home?.id;
  // Home attacks the right-hand goal (x = L), away attacks x = 0.
  const intoRight = goals.filter((g) => g.team === homeId);
  const intoLeft = goals.filter((g) => g.team !== homeId);
  const stripes = 10;
  const line = { fill: "none", stroke: "var(--pitch-line)", strokeWidth: 3.2 } as const;
  const rect = (x: number, y: number, w: number, h: number) => {
    const [x1, y1] = at(x, y);
    const [x2, y2] = at(x + w, y + h);
    return { x: Math.min(x1, x2), y: Math.min(y1, y2), width: Math.abs(x2 - x1), height: Math.abs(y2 - y1) };
  };
  const pt = (x: number, y: number) => at(x, y).join(",");
  const arc = (cx: number, cy: number, r: number, a0: number, a1: number) => {
    // Angles in pitch coordinates, degrees; drawn as a polyline.
    const pts: string[] = [];
    for (let i = 0; i <= 24; i++) {
      const a = ((a0 + ((a1 - a0) * i) / 24) * Math.PI) / 180;
      pts.push(pt(cx + r * Math.cos(a), cy + r * Math.sin(a)));
    }
    return pts.join(" ");
  };
  const font = upright ? 34 : 30;

  /** Balls in a net and their labels, stacked from the middle of the goal. */
  const netGoals = (list: PitchGoal[], extra: number, right: boolean) => {
    const all: (PitchGoal | null)[] = [...list, ...Array.from({ length: extra }, () => null)];
    const gx = right ? L + 14 : -14;
    const step = Math.min(17, 73 / Math.max(all.length, 1));
    const rowH = font * 1.32;
    const top = W / 2 - ((list.length - 1) * rowH) / 2;
    return (
      <g>
        {all.map((g, i) => {
          const gy = W / 2 + (i - (all.length - 1) / 2) * step;
          const [bx, by] = at(gx, gy);
          return <circle key={g?.id ?? `n${i}`} cx={bx} cy={by} r={9} fill="#fff" stroke="#1b1b1b" strokeWidth={2} />;
        })}
        {list.map((g, i) => {
          // Wide: a column beside the net, first goal on top. Upright: a
          // column down the middle, read top to bottom in match order.
          const n = list.length;
          const [tx, ty] = upright
            ? at(right ? L - 85 - i * rowH : 85 + (n - 1 - i) * rowH, W / 2)
            : at(right ? L - 70 : 70, top + i * rowH);
          return (
            <text
              key={g.id}
              x={tx}
              y={ty}
              textAnchor={upright ? "middle" : right ? "end" : "start"}
              dominantBaseline="middle"
              fontSize={font}
              fill="#fff"
              style={{ paintOrder: "stroke", stroke: "rgb(0 0 0 / 0.35)", strokeWidth: 5 }}
            >
              <tspan fontWeight={800}>{g.label}</tspan>{" "}
              <tspan fontWeight={500}>
                {g.scorer ?? "Goal"}
                {g.ownGoal ? " (og)" : g.penalty ? " (pen)" : ""}
              </tspan>
            </text>
          );
        })}
      </g>
    );
  };

  const [cx, cy] = at(L / 2, W / 2);
  const nameAt = (x: number) => at(x, upright ? W / 2 : W - 70);
  const title = `${home?.name ?? "Home"} ${score ? `${score[0]}, ${away?.name ?? "away"} ${score[1]}` : `against ${away?.name ?? "away"}`}. ${status}.`;

  return (
    <figure className="w-full">
      <svg viewBox={`0 0 ${vw} ${vh}`} className="block h-auto w-full" role="img" aria-label={title}>
        <defs>
          <pattern id="pq-net" width="8" height="8" patternUnits="userSpaceOnUse">
            <path d="M0 0L8 8M8 0L0 8" stroke="rgb(255 255 255 / 0.45)" strokeWidth="1" />
          </pattern>
        </defs>
        <rect x={0} y={0} width={vw} height={vh} rx={18} fill="var(--pitch)" />
        {/* Mowing stripes across the length. */}
        {Array.from({ length: stripes }, (_, i) =>
          i % 2 ? <rect key={i} {...rect((L / stripes) * i, 0, L / stripes, W)} fill="var(--pitch-2)" /> : null,
        )}
        {/* Markings. */}
        <rect {...rect(0, 0, L, W)} {...line} />
        <line x1={at(L / 2, 0)[0]} y1={at(L / 2, 0)[1]} x2={at(L / 2, W)[0]} y2={at(L / 2, W)[1]} {...line} />
        <circle cx={cx} cy={cy} r={91.5} {...line} />
        <circle cx={cx} cy={cy} r={4} fill="var(--pitch-line)" />
        {[0, 1].map((s) => {
          const x0 = s ? L - 165 : 0;
          const g0 = s ? L - 55 : 0;
          const spot = s ? L - 110 : 110;
          const dir = s ? 180 : 0;
          return (
            <g key={s}>
              <rect {...rect(x0, W / 2 - 201.5, 165, 403)} {...line} />
              <rect {...rect(g0, W / 2 - 91.5, 55, 183)} {...line} />
              <circle cx={at(spot, W / 2)[0]} cy={at(spot, W / 2)[1]} r={4} fill="var(--pitch-line)" />
              <polyline points={arc(spot, W / 2, 91.5, dir - 53, dir + 53)} {...line} />
              {/* Net. */}
              <rect {...rect(s ? L : -24, W / 2 - 36.6, 24, 73.2)} fill="url(#pq-net)" stroke="var(--pitch-line)" strokeWidth={3} />
            </g>
          );
        })}
        {[
          [0, 0, 0, 90],
          [L, 0, 90, 180],
          [L, W, 180, 270],
          [0, W, 270, 360],
        ].map(([x, y, a0, a1]) => (
          <polyline key={`${x}-${y}`} points={arc(x, y, 10, a0, a1)} {...line} />
        ))}

        {/* Each team's name, painted in the half it defends. */}
        {[
          [home, upright ? L / 2 - 215 : L / 4],
          [away, upright ? L / 2 + 215 : (3 * L) / 4],
        ].map(([t, x]) => {
          const tm = t as Team | undefined;
          const [nx, ny] = nameAt(x as number);
          return tm ? (
            <text
              key={tm.id}
              x={nx}
              y={ny}
              textAnchor="middle"
              dominantBaseline="middle"
              fontSize={upright ? 46 : 40}
              fontWeight={800}
              fill="rgb(255 255 255 / 0.2)"
              style={{ fontStretch: "75%" }}
            >
              {tm.name}
            </text>
          ) : null;
        })}

        {netGoals(intoRight, unlabeled[0], true)}
        {netGoals(intoLeft, unlabeled[1], false)}

        {/* The score in the centre circle. */}
        <text
          x={cx}
          y={cy + 4}
          textAnchor="middle"
          dominantBaseline="middle"
          fontSize={96}
          fontWeight={800}
          fill="#fff"
          style={{ fontStretch: "70%", paintOrder: "stroke", stroke: "rgb(0 0 0 / 0.25)", strokeWidth: 6 }}
        >
          {score ? `${score[0]}–${score[1]}` : "v"}
        </text>
        <text
          x={cx}
          y={cy + 91.5 + 40}
          textAnchor="middle"
          fontSize={upright ? 32 : 28}
          fontWeight={600}
          fill="#fff"
          style={{ paintOrder: "stroke", stroke: "rgb(0 0 0 / 0.25)", strokeWidth: 4 }}
        >
          {status}
        </text>
      </svg>
    </figure>
  );
}
