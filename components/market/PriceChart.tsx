import { cents, tokenPrice, utcDate } from "@/lib/format";
import type { PriceHistory } from "@/lib/market/data";

/**
 * A server-drawn line chart (no chart library). For a claim market it can overlay the best ask on the board and
 * Owed pool's bid, so a trader sees the market price, the cheapest seller and the instant buyer on one picture.
 */
export function PriceChart({ h, bestAskRate, bidRate }: { h: PriceHistory; bestAskRate?: number | null; bidRate?: number | null }) {
  const W = 900;
  const H = 230;
  const pad = { l: 8, r: 8, t: 12, b: 8 };
  const xs = h.points.map((p) => p[0]);
  const overlays = h.unit === "rate" ? [bestAskRate, bidRate].filter((v): v is number => typeof v === "number" && v > 0) : [];
  const ys = [...h.points.map((p) => p[1]), ...overlays];
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  let [y0, y1] = [Math.min(...ys), Math.max(...ys)];
  const padY = (y1 - y0 || y1 * 0.1 || 1) * 0.12;
  y0 = Math.max(0, y0 - padY);
  y1 = y1 + padY;
  const X = (t: number) => pad.l + ((t - x0) / (x1 - x0 || 1)) * (W - pad.l - pad.r);
  const Y = (v: number) => pad.t + (1 - (v - y0) / (y1 - y0 || 1)) * (H - pad.t - pad.b);
  const fmt = (v: number) => (h.unit === "rate" ? cents(v) : tokenPrice(v));
  const line = h.points.map(([t, v], i) => `${i ? "L" : "M"}${X(t).toFixed(1)},${Y(v).toFixed(1)}`).join(" ");
  const area = `${line} L${X(x1).toFixed(1)},${(H - pad.b).toFixed(1)} L${X(x0).toFixed(1)},${(H - pad.b).toFixed(1)} Z`;
  const first = h.points[0][1];
  const last = h.points[h.points.length - 1][1];
  const change = first > 0 ? (last / first - 1) * 100 : null;
  const hLine = (v: number, cls: string) => <line x1={pad.l} x2={W - pad.r} y1={Y(v)} y2={Y(v)} className={cls} strokeDasharray="5 4" strokeWidth={1.5} />;
  const showAsk = typeof bestAskRate === "number" && bestAskRate > 0 && h.unit === "rate";
  const showBid = typeof bidRate === "number" && bidRate > 0 && h.unit === "rate";
  const summary = `${h.label}: from ${fmt(first)} to ${fmt(last)} between ${utcDate(new Date(x0).toISOString())} and ${utcDate(new Date(x1).toISOString())}.`;
  return (
    <figure className="m-0">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <figcaption className="text-sm text-text-muted">{h.label}</figcaption>
        <span className="text-sm tabular-nums">
          <span className="t-figure">{fmt(last)}</span>
          {change !== null && <span className={`ml-2 ${change >= 0 ? "text-mint" : "text-coral"}`}>{change >= 0 ? "+" : "−"}{Math.abs(change).toFixed(1)}%</span>}
          <span className="ml-1 text-text-faint">over the period</span>
        </span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={summary} className="mt-3 h-auto w-full text-violet">
        <path d={area} className="fill-violet/10" />
        <path d={line} fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" />
        <circle cx={X(x1)} cy={Y(last)} r={3.5} className="fill-violet" />
        {showAsk && hLine(bestAskRate!, "stroke-coral")}
        {showBid && hLine(bidRate!, "stroke-mint")}
      </svg>
      <div className="mt-1 flex justify-between text-xs text-text-faint" aria-hidden>
        <span>{utcDate(new Date(x0).toISOString())}</span>
        <span>{utcDate(new Date(x1).toISOString())}</span>
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-text-muted" aria-label="Chart legend">
        <li className="inline-flex items-center gap-1.5"><span aria-hidden className="h-0.5 w-4 bg-violet" />{h.unit === "rate" ? "Market price (DEX)" : "Price"} {fmt(last)}</li>
        {showAsk && <li className="inline-flex items-center gap-1.5"><span aria-hidden className="w-4 border-t-2 border-dashed border-coral" />Best ask on Owed {fmt(bestAskRate!)}</li>}
        {showBid && <li className="inline-flex items-center gap-1.5"><span aria-hidden className="w-4 border-t-2 border-dashed border-mint" />Owed pool bid ($10k claim) {fmt(bidRate!)}</li>}
      </ul>
    </figure>
  );
}
