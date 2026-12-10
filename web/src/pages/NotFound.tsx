import { Link } from "react-router";
import { usePageTitle } from "../lib/usePageTitle";

export function NotFound() {
  usePageTitle("Not found");
  return (
    <div className="mx-auto max-w-xl px-4 py-20">
      <h1 className="display text-[44px]">Off the pitch</h1>
      <p className="mt-2 text-ink-soft">There is no page at this address.</p>
      <Link to="/" className="btn btn-primary mt-6">
        Back to the table
      </Link>
    </div>
  );
}
