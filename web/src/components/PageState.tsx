import type { ReactNode } from "react";
import { Link } from "react-router";
import { ApiError } from "../api/client";

export function Loading({ label = "Loading" }: { label?: string }) {
  return (
    <div role="status" aria-live="polite" className="flex min-h-[40vh] items-center justify-center">
      <div className="flex items-center gap-3 text-ink-soft">
        <span className="relative inline-flex h-3 w-3">
          <span className="live-dot absolute inset-0 rounded-full bg-amber" />
        </span>
        <span className="text-[14px]">{label}</span>
      </div>
    </div>
  );
}

export function ErrorState({
  error,
  retry,
  children,
}: {
  error: unknown;
  retry?: () => void;
  children?: ReactNode;
}) {
  const msg = error instanceof ApiError || error instanceof Error ? error.message : "Something went wrong.";
  return (
    <div role="alert" className="mx-auto max-w-xl py-16">
      <h2 className="display text-[30px]">That did not load</h2>
      <p className="mt-2 text-ink-soft">{msg}</p>
      <div className="mt-5 flex flex-wrap gap-3">
        {retry && (
          <button
            onClick={retry}
            className="rounded-[var(--radius)] bg-amber px-4 py-2 text-[14px] font-semibold text-night hover:brightness-110"
          >
            Try again
          </button>
        )}
        {children}
        <Link to="/replay" className="rounded-[var(--radius)] border border-chalk-bright px-4 py-2 text-[14px] hover:border-ink-soft">
          Watch the Matchday 8 replay
        </Link>
      </div>
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="py-6 text-ink-soft">
      <p className="font-semibold text-ink">{title}</p>
      {children && <div className="mt-1 text-[14px]">{children}</div>}
    </div>
  );
}
