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
  chances,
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
  /** Before kickoff: home win, draw, away win, painted in each half. */
  chances?: [number, number, number] | null;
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


  /** A ball: white with a dark centre panel, ringed in the scoring club's color. */
  const ball = (x: number, y: number, ring: string, key: string) => (
    <g key={key}>
      <circle cx={x} cy={y} r={15} fill="#fff" stroke={ring} strokeWidth={5} />
      <path
        d={`M${x} ${y - 6}l5.7 4.1-2.2 6.7h-7l-2.2-6.7Z`}
        fill="#1b1b1b"
      />
    </g>
  );

  /** Balls in a net and their labels: a header plate naming the club whose
   * goals these are, then one row per goal, read top to bottom in match order. */
  const netGoals = (list: PitchGoal[], extra: number, right: boolean, scorer: Team | undefined) => {
    const n = list.length + extra;
    const gx = right ? L + 12 : -12;
    const step = Math.min(30, 66 / Math.max(n - 1, 1));
    const rowH = font * 1.55;
    const ring = scorer?.color ?? "#fff";
    const rows: { key: string; text: string; strong?: string; header?: boolean }[] =
      list.length > 0
        ? [
            { key: "h", text: `${scorer?.name ?? ""} goals`, header: true },
            ...list.map((g) => ({
              key: g.id,
              strong: g.label,
              text: `${g.scorer ?? "Goal"}${g.ownGoal ? " (og)" : g.penalty ? " (pen)" : ""}`,
            })),
          ]
        : [];
    const chars = Math.max(0, ...rows.map((r) => (r.strong ? r.strong.length + 1 : 0) + r.text.length));
    const w = chars * font * 0.52 + font * (1.6);
    const top = W / 2 - ((rows.length - 1) * rowH) / 2;
    return (
      <g>
        {Array.from({ length: n }, (_, i) => {
          const gy = W / 2 + (i - (n - 1) / 2) * step;
          const [bx, by] = at(gx, gy);
          return ball(bx, by, ring, `b${i}`);
        })}
        {rows.length > 0 &&
          (() => {
            // Wide: a column just outside the six-yard box. Upright: down the
            // middle, inside the attacking half.
            const k = rows.length;
            const pos = (i: number) =>
              upright
                ? at(right ? L - 92 - i * rowH : 92 + (k - 1 - i) * rowH, W / 2)
                : at(right ? L - 66 : 66, top + i * rowH);
            const [ax, ay] = pos(0);
            const [, by2] = pos(k - 1);
            const y0 = Math.min(ay, by2) - font * 0.75;
            const x0 = upright ? ax - w / 2 : right ? ax - w : ax;
            return (
              <g>
                <rect x={x0} y={y0} width={w} height={Math.abs(by2 - ay) + font * 1.5} rx={9} fill="rgb(10 20 14 / 0.62)" />
                {rows.map((r, i) => {
                  // Rows run down the screen in match order in both layouts.
                  const yy = Math.min(ay, by2) + i * rowH;
                  return (
                    <g key={r.key}>
                      {r.header && (
                        <rect
                          x={x0 + font * 0.45}
                          y={yy - font * 0.3}
                          width={font * 0.6}
                          height={font * 0.6}
                          rx={3}
                          fill={ring}
                          stroke="#fff"
                          strokeWidth={1.5}
                        />
                      )}
                      <text
                        x={x0 + (r.header ? font * 1.25 : font * 0.5)}
                        y={yy}
                        dominantBaseline="central"
                        fontSize={r.header ? font * 0.85 : font}
                        fill={r.header ? "rgb(255 255 255 / 0.85)" : "#fff"}
                        fontWeight={r.header ? 600 : 500}
                      >
                        {r.strong && <tspan fontWeight={800}>{r.strong} </tspan>}
                        {r.text}
                      </text>
                    </g>
                  );
                })}
              </g>
            );
          })()}
      </g>
    );
  };

  const [cx, cy] = at(L / 2, W / 2);
  const nameAt = (x: number) => at(x, upright ? W / 2 : W - 70);
  const title = `${home?.name ?? "Home"} ${score ? `${score[0]}, ${away?.name ?? "away"} ${score[1]}` : `against ${away?.name ?? "away"}`}. ${status}.`;

  return (
    <figure className="w-full">
      <svg
        viewBox={`0 0 ${vw} ${vh}`}
        className="block h-auto w-full"
        style={upright && goals.length === 0 ? { maxHeight: "58vh" } : undefined}
        role="img"
        aria-label={chances && !score ? `${title} Chances: ${home?.name} win ${Math.round(chances[0] * 100)}%, draw ${Math.round(chances[1] * 100)}%, ${away?.name} win ${Math.round(chances[2] * 100)}%.` : title}
      >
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

        {/* Each team's name (and before kickoff its chance of winning), painted in the half it defends. */}
        {[
          [home, upright ? L / 2 - 215 : L / 4, chances?.[0]],
          [away, upright ? L / 2 + 215 : (3 * L) / 4, chances?.[2]],
        ].map(([t, x, p]) => {
          const tm = t as Team | undefined;
          if (!tm) return null;
          const [nx, ny] = nameAt(x as number);
          if (p != null && chances) {
            // Upright, keep clear of the kickoff time and draw chance under the circle.
            // The home block sits below the kickoff lines; the away block above the circle.
            const along = upright
              ? (x as number) < L / 2
                ? L / 2 - 268
                : L / 2 + 200
              : (x as number) < L / 2
                ? 365
                : L - 365;
            const [px, py] = at(along, W / 2);
            return (
              <g key={tm.id}>
                {!upright && <rect x={px - 125} y={py - 100} width={250} height={160} rx={14} fill="rgb(10 20 14 / 0.45)" />}
                <text x={px} y={py - 10} textAnchor="middle" fontSize={upright ? 90 : 100} fontWeight={800} fill="#fff" style={{ fontStretch: "70%" }}>
                  {Math.round((p as number) * 100)}%
                </text>
                <text x={px} y={py + (upright ? 32 : 40)} textAnchor="middle" fontSize={30} fontWeight={600} fill="rgb(255 255 255 / 0.92)">
                  {tm.name} win
                </text>
              </g>
            );
          }
          return (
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
          );
        })}

        {netGoals(intoRight, unlabeled[0], true, home)}
        {netGoals(intoLeft, unlabeled[1], false, away)}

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
        {chances && !score && (
          <text x={cx} y={cy + 91.5 + 82} textAnchor="middle" fontSize={32} fontWeight={700} fill="#fff" style={{ paintOrder: "stroke", stroke: "rgb(0 0 0 / 0.25)", strokeWidth: 4 }}>
            Draw {Math.round(chances[1] * 100)}%
          </text>
        )}
      </svg>
    </figure>
  );
}
