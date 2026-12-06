"use client";
import { useState } from "react";
import { shortAddr } from "@/lib/format";

/** Truncated address in JetBrains Mono with a copy button (full address in title + screen-reader label). */
export function AddressMono({ address, href }: { address: string; href?: string | null }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard blocked — the full address is still in the title */
    }
  };
  const text = <span className="font-mono text-sm">{shortAddr(address)}</span>;
  return (
    <span className="inline-flex items-center gap-1.5" title={address}>
      {href ? (
        <a href={href} target="_blank" rel="noopener noreferrer" className="text-text underline-offset-2 hover:underline" aria-label={`${address} (opens explorer)`}>
          {text}
        </a>
      ) : (
        text
      )}
      <button
        type="button"
        onClick={copy}
        className="rounded-md p-1 text-text-faint hover:text-text focus-visible:outline-2 focus-visible:outline-violet"
        aria-label={copied ? "Copied" : `Copy address ${address}`}
      >
        {copied ? (
          <svg viewBox="0 0 20 20" className="h-3.5 w-3.5 text-mint" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
            <path d="M4 10.5l4 4 8-9" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        ) : (
          <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={1.75} aria-hidden>
            <rect x="7" y="7" width="10" height="10" rx="2" />
            <path d="M13 7V5a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2" />
          </svg>
        )}
      </button>
    </span>
  );
}
