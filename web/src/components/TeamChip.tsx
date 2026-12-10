import { Link } from "react-router";
import type { Team } from "../api/types";
import { useLeague } from "../lib/league";

/** A team's color as a small rounded swatch. Never a crest. */
export function Chip({ color, size = 10 }: { color: string; size?: number }) {
  return (
    <span
      aria-hidden
      className="inline-block shrink-0 rounded-[3px]"
      style={{
        width: size,
        height: size,
        background: color,
        boxShadow: "inset 0 0 0 1px rgb(0 0 0 / 0.18)",
      }}
    />
  );
}

/** A plain football shirt in the team's color, for headers. A shape every
 * club wears, so it identifies without borrowing anyone's marks. */
export function Shirt({ color, size = 40, className = "" }: { color: string; size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden className={`shrink-0 ${className}`}>
      <path
        d="M17 5 9 8.5 2.5 17l6.5 5 3-3.2V43h24V18.8l3 3.2 6.5-5L39 8.5 31 5c-1 3-3.6 5-7 5s-6-2-7-5Z"
        fill={color}
        stroke="rgb(0 0 0 / 0.28)"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path d="M17 5c1 3 3.6 5 7 5s6-2 7-5" fill="none" stroke="rgb(0 0 0 / 0.3)" strokeWidth="1.2" />
    </svg>
  );
}

/** A team as fans read it: swatch and name, linking to its page. `code`
 * shows the three-letter code instead, for the tightest spots. */
export function TeamChip({
  team,
  link = true,
  code = false,
  size = 10,
  className = "",
  strong = false,
}: {
  team: Team | undefined;
  link?: boolean;
  code?: boolean;
  size?: number;
  className?: string;
  strong?: boolean;
}) {
  const { base } = useLeague();
  if (!team) return null;
  const body = (
    <>
      <Chip color={team.color} size={size} />
      <span className={`truncate ${strong ? "font-semibold" : ""}`}>{code ? team.code : team.name}</span>
    </>
  );
  const cls = `inline-flex min-w-0 items-center gap-2 ${className}`;
  return link ? (
    <Link
      to={`${base}/team/${team.code}`}
      className={`${cls} hover:underline hover:decoration-line-strong`}
      title={team.full_name ?? team.name}
    >
      {body}
    </Link>
  ) : (
    <span className={cls} title={team.full_name ?? team.name}>
      {body}
    </span>
  );
}
