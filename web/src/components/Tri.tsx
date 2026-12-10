/** Direction of a change, drawn (the type family has no arrow glyphs). */
export function Tri({ up, size = 8, className = "" }: { up: boolean; size?: number; className?: string }) {
  return (
    <svg
      viewBox="0 0 10 10"
      width={size}
      height={size}
      aria-hidden
      className={`inline-block shrink-0 ${className}`}
      style={{ fill: "currentColor" }}
    >
      {up ? <path d="M5 1.2 9.4 8.8H.6Z" /> : <path d="M5 8.8.6 1.2h8.8Z" />}
    </svg>
  );
}
