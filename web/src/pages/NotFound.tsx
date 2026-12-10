import { Link } from "react-router";
import { usePageTitle } from "../lib/usePageTitle";

export function NotFound() {
  usePageTitle("Not found");
  return (
    <div className="mx-auto max-w-xl px-4 py-20">
      <h1 className="display text-[44px]">Off the pitch</h1>
      <p className="mt-2 text-ink-soft">There is no page at this address.</p>
      <Link to="/" className="mt-6 inline-block rounded-[var(--radius)] bg-amber px-4 py-2 text-[14px] font-semibold text-night">
        Back to the table
      </Link>
    </div>
  );
}
