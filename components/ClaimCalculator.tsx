"use client";
/**
 * Home hero toy: "You lost $X in <incident>" → cash today from Owed's pool vs. waiting for recovery.
 * The numbers run through the SAME pure bid model as the real offer (lib/pricing/bid.ts computeBid), fed with the
 * server's live inputs (CoinGecko prices, attacker-wallet values, recovery progress). Nothing here is made up:
 * an incident Owed can't bid on yet shows the wait range and "coming soon", never a bid.
 */
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { computeBid, type BidInputs } from "@/lib/pricing/bid";
import { usd } from "@/lib/format";
import { TokenLogo } from "./TokenLogo";
import { Arrow, ButtonLink } from "./ui";

export interface CalcHack {
  id: string;
  name: string;
  logo: string | null;
  supported: boolean; // Owed can verify losses and bid today
  inputs: Omit<BidInputs, "verifiedLossUsd" | "capUsd"> | null; // null = live data unavailable right now
  capUsd: number;
  fetchedAt: string | null;
}

const MIN = 100;
const MAX = 1_000_000;
// Slider is logarithmic: $100 … $1M feels even across the track.
const toT = (v: number) => (Math.log10(Math.min(MAX, Math.max(MIN, v))) - 2) / 4;
const fromT = (t: number) => {
  const raw = 10 ** (2 + 4 * t);
  const step = raw >= 100_000 ? 5_000 : raw >= 10_000 ? 500 : raw >= 1_000 ? 50 : 10;
  return Math.round(raw / step) * step;
};

/** Eases a number toward its target so the figures roll instead of jumping (instant under reduced motion). */
function useTween(target: number | null, ms = 450): number | null {
  const [v, setV] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    if (target === null) {
      from.current = null;
      return;
    }
    const start = from.current ?? target;
    const dur = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : ms;
    const t0 = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const k = dur === 0 ? 1 : Math.min(1, (now - t0) / dur);
      const x = start + (target - start) * (1 - (1 - k) ** 3);
      from.current = x;
      setV(x);
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return target === null ? null : (v ?? target);
}

export function ClaimCalculator({ hacks, initialId }: { hacks: CalcHack[]; initialId: string }) {
  const [id, setId] = useState(initialId);
  const [loss, setLoss] = useState(10_000);
  const [draft, setDraft] = useState("10,000");
  const amountId = useId();
  const sliderId = useId();
  const h = hacks.find((x) => x.id === id) ?? hacks[0];

  const bid = h?.inputs ? computeBid({ ...h.inputs, verifiedLossUsd: loss, capUsd: h.capUsd }) : null;
  const cash = h?.supported && bid ? bid.bidUsd : null;
  const waitLow = bid ? loss * bid.holdRange.lowRate : null;
  const waitHigh = bid ? loss * bid.holdRange.highRate : null;

  const cashT = useTween(cash);
  const lowT = useTween(waitLow);
  const highT = useTween(waitHigh);

  const commit = (v: number) => {
    const c = Math.min(MAX, Math.max(MIN, Math.round(v)));
    setLoss(c);
    setDraft(c.toLocaleString("en-US"));
  };

  if (!h) return null;
  const cents = (r: number) => `${(r * 100).toLocaleString("en-US", { maximumFractionDigits: r < 0.1 ? 1 : 0 })}¢`;

  return (
    <div className="relative mx-auto mt-10 w-full max-w-2xl text-left">
      <div className="rounded-3xl border border-line bg-surface/80 shadow-[0_30px_80px_-30px_rgba(0,0,0,0.6)] backdrop-blur">
        {/* Question: the incident and the amount */}
        <div className="p-5 sm:p-6">
          <div className="text-xs uppercase tracking-wider text-text-faint">Try it: what is your claim worth today?</div>
          <div className="mt-3 flex flex-wrap gap-2" role="radiogroup" aria-label="Which hack hit you?">
            {hacks.map((x) => (
              <button
                key={x.id}
                type="button"
                role="radio"
                aria-checked={x.id === h.id}
                onClick={() => setId(x.id)}
                className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-violet ${
                  x.id === h.id ? "border-mint bg-mint/10 text-text" : "border-line text-text-muted hover:border-text-faint hover:text-text"
                }`}
              >
                <TokenLogo src={x.logo} name={x.name} size={18} />
                {x.name}
              </button>
            ))}
          </div>

          <div className="mt-5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <label htmlFor={amountId} className="text-text-muted">I lost</label>
            <span className="t-figure text-coral">
              $
              <input
                id={amountId}
                inputMode="numeric"
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value);
                  const n = Number(e.target.value.replace(/[^0-9.]/g, ""));
                  if (Number.isFinite(n) && n >= MIN && n <= MAX) setLoss(Math.round(n));
                }}
                onBlur={() => commit(Number(draft.replace(/[^0-9.]/g, "")) || MIN)}
                style={{ width: `${Math.max(2, draft.length) - 0.4}ch` }}
                className="rounded-md bg-transparent text-coral outline-none focus-visible:outline-2 focus-visible:outline-violet"
                aria-describedby={sliderId}
              />
            </span>
            <span className="text-text-muted">in the {h.name} hack</span>
          </div>
          <input
            id={sliderId}
            type="range"
            min={0}
            max={1000}
            value={Math.round(toT(loss) * 1000)}
            onChange={(e) => commit(fromT(Number(e.target.value) / 1000))}
            aria-label="Loss amount, $100 to $1,000,000"
            className="owed-range mt-4 w-full"
          />
          <div className="mt-1 flex justify-between text-xs text-text-faint"><span>$100</span><span>$1M</span></div>
        </div>

        {/* Perforation */}
        <div className="relative h-0" aria-hidden>
          <div className="mx-6 border-t-2 border-dashed border-line" />
          <div className="absolute -left-3 -top-3 h-6 w-6 rounded-full border border-line bg-paper [clip-path:inset(0_0_0_50%)]" />
          <div className="absolute -right-3 -top-3 h-6 w-6 rounded-full border border-line bg-paper [clip-path:inset(0_50%_0_0)]" />
        </div>

        {/* Answer: two ways out */}
        <div className="grid gap-5 p-5 sm:grid-cols-2 sm:p-6" aria-live="polite">
          <div>
            <div className="text-sm text-text-muted">Cash today, from Owed</div>
            {cash !== null ? (
              <>
                <div className="t-figure-lg text-mint tabular-nums">{usd(cashT)}</div>
                <div className="mt-1 text-sm text-text-muted">
                  {cents(bid!.bidRate)} per $1 · paid in one Solana transaction{bid!.limitedBy === "cap" ? ` · capped at ${usd(h.capUsd)} per claim` : ""}
                </div>
              </>
            ) : h.inputs === null ? (
              <div className="mt-1 text-text-muted">Live prices are loading slowly. Try again in a minute.</div>
            ) : (
              <>
                <div className="t-figure-lg text-text-faint">Coming soon</div>
                <div className="mt-1 text-sm text-text-muted">
                  Offers for {h.name} claims open soon.{" "}
                  <Link href={`/hack/${h.id}#register`} className="text-violet hover:underline">Register your loss →</Link>
                </div>
              </>
            )}
          </div>
          <div>
            <div className="text-sm text-text-muted">Or wait for the recovery</div>
            {waitLow !== null && waitHigh !== null ? (
              <>
                <div className="t-figure-lg text-amber tabular-nums">
                  <span className="text-lg text-text-muted">up to </span>
                  {usd(highT)}
                </div>
                <div className="mt-1 text-sm text-text-muted">
                  If every stolen dollar comes back. Recovered so far covers {usd(lowT)}. No payout date: often years.
                </div>
              </>
            ) : (
              <div className="mt-1 text-text-muted">Unavailable right now</div>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-3 border-t border-line p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <p className="text-xs text-text-faint">
            Estimate from live CoinGecko prices and {h.name}&apos;s recovery so far. Your firm offer comes after Owed verifies your loss. Not financial advice.
          </p>
          {h.supported ? (
            <ButtonLink href={`/claim/new?hack=${h.id}`} className="shrink-0">
              Get cash for my claim <Arrow />
            </ButtonLink>
          ) : (
            <ButtonLink href={`/hack/${h.id}#register`} className="shrink-0">
              Register my loss <Arrow />
            </ButtonLink>
          )}
        </div>
      </div>
    </div>
  );
}
