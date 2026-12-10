import { useState } from "react";

/** Share a quake: copy its link, post it, use the phone's share sheet, or
 * download the card at the size each network wants. */
export function ShareBar({ id, text }: { id: string; text: string }) {
  const [copied, setCopied] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const url = `${window.location.origin}/q/${id}`;
  const card = (fmt: "og" | "square" | "story") => `/api/cards/${id}.png?format=${fmt}`;
  const canShare = typeof navigator !== "undefined" && "share" in navigator;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setNote(`Copy this link: ${url}`);
    }
  };

  const share = async () => {
    try {
      const resp = await fetch(card("square"));
      const blob = await resp.blob();
      const file = new File([blob], `pitchquake-${id}.png`, { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], text: `${text} ${url}` });
      } else {
        await navigator.share({ url, text });
      }
    } catch (err) {
      if ((err as Error).name !== "AbortError") setNote("Sharing did not work here. Copy the link instead.");
    }
  };

  const btn = "rounded-[var(--radius)] border border-chalk-bright px-3 py-2 text-[14px] hover:border-ink-soft";
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {canShare && (
          <button onClick={share} className="rounded-[var(--radius)] bg-amber px-4 py-2 text-[14px] font-semibold text-night hover:brightness-110">
            Share
          </button>
        )}
        <button onClick={copy} className={canShare ? btn : "rounded-[var(--radius)] bg-amber px-4 py-2 text-[14px] font-semibold text-night hover:brightness-110"}>
          {copied ? "Link copied" : "Copy link"}
        </button>
        <a
          className={btn}
          href={`https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`}
          target="_blank"
          rel="noreferrer"
        >
          Post on X
        </a>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-ink-soft">
        <span>Download the card:</span>
        <a className="underline hover:text-ink" href={card("og")} download={`pitchquake-${id}-wide.png`}>
          Wide (X, links)
        </a>
        <a className="underline hover:text-ink" href={card("square")} download={`pitchquake-${id}-post.png`}>
          Post (Instagram)
        </a>
        <a className="underline hover:text-ink" href={card("story")} download={`pitchquake-${id}-story.png`}>
          Story
        </a>
      </div>
      {note && (
        <p role="status" className="mt-2 break-all text-[13px] text-ink-soft">
          {note}
        </p>
      )}
    </div>
  );
}
