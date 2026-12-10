import { Link } from "react-router";
import type { Team } from "../api/types";
import { useLeague } from "../lib/league";

/** A flat color square and the team code. Never a crest. */
export function Chip({ color, size = 10 }: { color: string; size?: number }) {
  return (
    <span
      aria-hidden
      className="inline-block shrink-0 rounded-[2px] ring-1 ring-black/30"
      style={{ width: size, height: size, background: color }}
    />
  );
}

export function TeamChip({
  team,
  link = true,
  showName = false,
  size = 10,
  className = "",
}: {
  team: Team | undefined;
  link?: boolean;
  showName?: boolean;
  size?: number;
  className?: string;
}) {
  const { base } = useLeague();
  if (!team) return null;
  const body = (
    <>
      <Chip color={team.color} size={size} />
      <span className="display text-[17px] tracking-wide">{team.code}</span>
      {showName && <span className="truncate text-[13px] text-ink-soft">{team.name}</span>}
    </>
  );
  const cls = `inline-flex min-w-0 items-center gap-1.5 ${className}`;
  return link ? (
    <Link to={`${base}/team/${team.code}`} className={`${cls} hover:text-amber`} title={team.full_name ?? team.name}>
      {body}
    </Link>
  ) : (
    <span className={cls} title={team.full_name ?? team.name}>
      {body}
    </span>
  );
}
