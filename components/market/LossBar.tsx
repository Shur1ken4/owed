import { usd } from "@/lib/format";
import type { LossSegment } from "@/lib/market/book";

const tone: Record<LossSegment["key"], { bar: string; dot: string }> = {
  recovered: { bar: "bg-mint", dot: "bg-mint" },
  frozen: { bar: "bg-violet", dot: "bg-violet" },
  pledged: { bar: "bg-amber", dot: "bg-amber" },
  attacker: { bar: "bg-coral", dot: "bg-coral" },
  untraced: { bar: "bg-line", dot: "bg-line" },
};

const pct = (s: number) => `${(s * 100).toFixed(s > 0 && s < 0.01 ? 1 : 0)}%`;

/** "Where the $295M is now": one stacked bar of the total loss. */
export function LossBar({ totalUsd, segments }: { totalUsd: number; segments: LossSegment[] }) {
  if (segments.length === 0) return null;
  return (
    <figure className="m-0">
      <figcaption className="text-sm text-text-muted">Where the {usd(totalUsd, { compact: true })} is now</figcaption>
      <div className="mt-2 flex h-3 w-full overflow-hidden rounded-full bg-surface-2" role="img" aria-label={segments.map((s) => `${s.label} ${pct(s.share)}`).join(", ")}>
        {segments.map((s) => (
          <span key={s.key} className={tone[s.key].bar} style={{ width: `${Math.max(s.share * 100, 0.6)}%` }} />
        ))}
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-text-muted">
        {segments.map((s) => (
          <li key={s.key} className="inline-flex items-center gap-1.5">
            <span aria-hidden className={`h-2 w-2 rounded-full ${tone[s.key].dot}`} />
            {s.label} <span className="tabular-nums text-text">{usd(s.usd, { compact: true })}</span> <span className="tabular-nums">({pct(s.share)})</span>
          </li>
        ))}
      </ul>
    </figure>
  );
}
