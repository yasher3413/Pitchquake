import { Link, useRouteError } from "react-router";

/** Last line of defense: a render error shows a way back instead of a blank page. */
export function RouteError() {
  const err = useRouteError() as Error | undefined;
  return (
    <div className="mx-auto max-w-xl px-4 py-20">
      <h1 className="display text-[40px]">This page hit an error</h1>
      <p className="mt-2 text-ink-soft">{err?.message ?? "Something unexpected happened."}</p>
      <div className="mt-6 flex gap-3">
        <button onClick={() => window.location.reload()} className="rounded-[6px] bg-[#f2c14e] px-4 py-2 text-[14px] font-semibold text-[#0e1714]">
          Reload
        </button>
        <Link to="/" className="rounded-[6px] border border-[#3d5148] px-4 py-2 text-[14px]">
          Back to the table
        </Link>
      </div>
    </div>
  );
}
