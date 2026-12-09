"use client";
/**
 * Victim flow (DESIGN.md §6.4): ① Connect ② Your loss ③ Your offer ④ Paid.
 * The browser never sends amounts: the server recomputes the loss, sizes the claim and locks the bid.
 * Wallet prompts: sign "create-claim" → sign "sell" → sign the sale transaction (treasury already signed).
 */
import { base58 } from "@metaplex-foundation/umi/serializers";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { VersionedTransaction } from "@solana/web3.js";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { AddressMono } from "@/components/AddressMono";
import { Ticket } from "@/components/Ticket";
import { Button, CoinGeckoAttribution, ExtLink, GeckoTerminalAttribution, StatusPill } from "@/components/ui";
import { WalletButton } from "@/components/WalletButton";
import type { DemoVictim } from "@/lib/claims/demo";
import { pct, tokenPrice, usd, utcDate, utcTime } from "@/lib/format";
import { proofMessage, type ProofAction } from "@/lib/solana/proofMessage";

export interface FlowHack {
  id: string;
  name: string;
  chain: string;
  date: string;
  lossMode: "wallet_drain" | "protocol_snapshot";
  recoveryToken: { symbol: string; claimUrl: string } | null;
}

interface LossAsset { symbol: string; mint: string; amount: string; priceUsdAtHack: string | null; priceTime: string | null; priceSource: string; valueUsd: string | null }
interface LossReport { wallet: string; assets: LossAsset[]; totalUsd: string | null; sourceTxs: { signature: string; explorer: string; note: string }[]; warnings: string[]; computedAt: string }
interface QuoteRes {
  claimUsd: number;
  heldNote: string | null;
  generatedAt: string;
  quote: null | {
    owed: { bidUsd: number; bidRate: number; fairRate: number; expectedRate: number; marketRate: number | null; limitedBy: string; warnings: string[]; assumptions: Record<string, number> };
    dex: { proceedsUsd: number; priceImpactPct: number; spotValueUsd: number; model: string } | null;
    redeemNowUsd: number | null;
    hold: { lowUsd: number; highUsd: number };
    notes: string[];
  };
}
interface ClaimRes { id: string; demo: boolean; verifiedLossUsd: number; bidUsd: number; status: string; mintExplorer: string | null; passportId: string; saleSignature: string | null; pqSigned?: boolean }

const STEPS = ["Connect", "Your loss", "Your offer", "Paid"];

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetch(path, { ...init, headers: { "content-type": "application/json", ...(init?.headers ?? {}) } });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((body as { error?: string }).error || `Request failed (${r.status})`);
  return body as T;
}

const NUMERALS = ["i", "ii", "iii", "iv"];

/** Paper-form progress: a ruled docket that fills in with your answers (desktop), a quiet line + ticks (mobile). */
function Docket({ step, answers }: { step: number; answers: (string | null)[] }) {
  return (
    <nav aria-label="Progress" className="contents">
      <div className="sticky top-16 z-10 -mx-4 mb-6 border-b border-ink/10 bg-paper/90 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6 lg:hidden">
        <p className="text-sm text-text-muted"><span className="font-display italic text-text">{NUMERALS[step - 1]}.</span> {STEPS[step - 1]} <span className="text-text-faint">· step {step} of 4</span></p>
        <div className="mt-2 grid grid-cols-4 gap-1.5">{STEPS.map((s, i) => <span key={s} className={`h-0.5 ${i < step ? "bg-ink" : "bg-ink/10"}`} />)}</div>
      </div>
      <ol className="sticky top-24 hidden lg:block">
        {STEPS.map((s, i) => {
          const n = i + 1;
          const state = n < step ? "done" : n === step ? "now" : "later";
          return (
            <li key={s} aria-current={state === "now" ? "step" : undefined} className="relative border-t border-ink/10 py-4 last:border-b">
              <div className="flex items-baseline gap-3">
                <span className={`w-7 font-display text-xl italic ${state === "later" ? "text-text-faint" : "text-text"}`}>{NUMERALS[i]}.</span>
                <span className={state === "later" ? "text-text-faint" : state === "now" ? "font-medium text-text" : "text-text-muted"}>{s}</span>
                {state === "now" && <span aria-hidden className="ml-auto h-1.5 w-1.5 rounded-full bg-mint" />}
              </div>
              {state === "done" && answers[i] && <p className="mt-1 pl-10 font-mono text-xs text-text-muted">{answers[i]}</p>}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** The question at the top of each step, written like a form, not a card title. */
function Question({ n, title, hint }: { n: number; title: string; hint?: React.ReactNode }) {
  return (
    <header className="mb-8">
      <p className="text-sm text-text-muted"><span className="font-display italic">{NUMERALS[n - 1]}.</span> Step {n} of 4</p>
      <h2 className="mt-2 t-h2">{title}</h2>
      {hint && <p className="mt-3 max-w-xl text-text-muted">{hint}</p>}
    </header>
  );
}

/** One ruled choice row with a lettered margin, like a paper form. */
function Choice({ letter, checked, onSelect, title, children }: { letter: string; checked: boolean; onSelect: () => void; title: React.ReactNode; children?: React.ReactNode }) {
  return (
    <label className={`group flex cursor-pointer gap-4 border-b border-ink/10 py-5 transition-colors ${checked ? "" : "hover:bg-ink/[0.02]"}`}>
      <span className={`w-6 pt-0.5 font-display text-lg italic ${checked ? "text-text" : "text-text-faint"}`}>{letter}</span>
      <span className="min-w-0 flex-1">{title}{children}</span>
      <input type="radio" name="mode" checked={checked} onChange={onSelect} className="peer sr-only" />
      <span aria-hidden className={`mt-1 grid h-5 w-5 shrink-0 place-items-center rounded-full border transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-violet ${checked ? "border-ink bg-ink" : "border-ink/30"}`}>
        {checked && <span className="h-1.5 w-1.5 rounded-full bg-paper" />}
      </span>
    </label>
  );
}

/** A ledger line: label, dotted leader, figure. */
function LedgerRow({ label, figure, note, strong }: { label: React.ReactNode; figure: React.ReactNode; note?: React.ReactNode; strong?: boolean }) {
  return (
    <div className="border-b border-ink/10 py-5">
      <div className="flex flex-wrap items-baseline gap-x-3">
        <span className={strong ? "font-medium text-text" : "text-text-muted"}>{label}</span>
        <span aria-hidden className="mb-1 hidden flex-1 border-b border-dotted border-ink/25 sm:block" />
        <span className={`basis-full whitespace-nowrap sm:basis-auto ${strong ? "t-figure-lg text-mint" : "t-figure"}`}>{figure}</span>
      </div>
      {note && <p className="mt-1 max-w-xl text-sm text-text-muted">{note}</p>}
    </div>
  );
}

function ErrorBox({ msg }: { msg: string }) {
  return <p role="alert" className="mt-6 border-l-2 border-coral py-1 pl-4 text-sm text-coral">{msg}</p>;
}

function CountUp({ value }: { value: number }) {
  // Rendered only after a sale (client-side), so window exists. Reduced motion: show the final number at once.
  const [reduced] = useState(() => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [v, setV] = useState(reduced ? value : 0);
  useEffect(() => {
    if (reduced) return;
    const t0 = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / 600);
      setV(value * (1 - (1 - k) ** 3));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, reduced]);
  return <>{usd(reduced ? value : v)}</>;
}

export function ClaimFlow({ hack, demos }: { hack: FlowHack; demos: DemoVictim[] }) {
  const { publicKey, signMessage, signTransaction } = useWallet();
  const { connection } = useConnection();
  const router = useRouter();
  const wallet = publicKey?.toBase58() ?? null;

  const [step, setStep] = useState(1);
  const [mode, setMode] = useState<"own" | "demo">(demos.length ? "demo" : "own");
  const [demoWallet, setDemoWallet] = useState(demos[0]?.wallet ?? "");
  const [loss, setLoss] = useState<LossReport | null>(null);
  const [offer, setOffer] = useState<QuoteRes | null>(null);
  const [claim, setClaim] = useState<ClaimRes | null>(null);
  const [sale, setSale] = useState<{ signature: string; explorer: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const lossWallet = mode === "own" ? wallet : demoWallet;

  // Switching wallets mid-flow would mix two people's claims: start over (a finished sale stays on screen).
  const [flowWallet, setFlowWallet] = useState(wallet);
  if (flowWallet !== wallet) {
    setFlowWallet(wallet);
    if (step !== 4) {
      setStep(1);
      setLoss(null);
      setOffer(null);
      setClaim(null);
      setError(null);
    }
  }
  // Changing whose loss is checked (own wallet ↔ demo victim, or another victim) also starts over.
  const [flowLoss, setFlowLoss] = useState(lossWallet);
  if (flowLoss !== lossWallet) {
    setFlowLoss(lossWallet);
    if (step !== 4) {
      setStep(1);
      setLoss(null);
      setOffer(null);
      setClaim(null);
      setError(null);
    }
  }
  const demo = mode === "demo";

  const sign = useCallback(
    async (action: ProofAction, claimId: string) => {
      if (!wallet || !signMessage) throw new Error("This wallet can't sign messages. Try Phantom or Solflare.");
      const message = proofMessage(action, claimId, wallet, Date.now());
      const sig = await signMessage(new TextEncoder().encode(message));
      return { message, signature: base58.deserialize(sig)[0] };
    },
    [wallet, signMessage],
  );

  async function loadLoss() {
    if (!lossWallet) return;
    setError(null);
    setBusy("Counting what the hackers took…");
    try {
      setLoss(await api<LossReport>(`/api/loss?hack=${hack.id}&wallet=${lossWallet}`));
      setStep(2);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function loadOffer() {
    if (!loss?.totalUsd || !lossWallet) return;
    setError(null);
    setBusy("Asking CoinGecko for prices…");
    try {
      setOffer(await api<QuoteRes>(`/api/hacks/${hack.id}/quote?usd=${encodeURIComponent(loss.totalUsd)}&wallet=${lossWallet}`));
      setStep(3);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  /** Creates (or fetches) the claim token: the server prices it and mints it; the browser sends no amounts. */
  async function ensureClaim(): Promise<ClaimRes> {
    if (claim) return claim;
    setBusy("Sign in your wallet to create your claim…");
    const p = await sign("create-claim", "new");
    setBusy("Printing your IOU…");
    const r = await api<{ claim: ClaimRes; passport: { pq: unknown | null } }>("/api/claims", { method: "POST", body: JSON.stringify({ hackId: hack.id, wallet, ...p, ...(demo ? { demoVictim: lossWallet } : {}) }) });
    const c = { ...r.claim, pqSigned: Boolean(r.passport?.pq) };
    setClaim(c);
    return c;
  }

  /** "List it instead": mint the claim token, then set an asking price on the claim's own page. */
  async function listInstead() {
    if (!wallet) return setError("Connect a wallet first.");
    setError(null);
    try {
      const c = await ensureClaim();
      if (c.status !== "open") return setError(`Claim ${c.id} can't be listed (status: ${c.status}).`);
      router.push(`/claim/${c.id}?list=1`);
    } catch (e) {
      const m = (e as Error).message || "Something went wrong.";
      setError(/reject|cancel|denied/i.test(m) ? "You cancelled in your wallet. Nothing was sent." : m);
    } finally {
      setBusy(null);
    }
  }

  async function accept() {
    if (!wallet || !signTransaction) return setError("Connect a wallet that can sign transactions.");
    setError(null);
    try {
      // 1. claim token (server prices + mints)
      const c = await ensureClaim();
      if (c.status === "sold") {
        setSale(c.saleSignature ? { signature: c.saleSignature, explorer: `https://explorer.solana.com/tx/${c.saleSignature}?cluster=devnet` } : null);
        setStep(4);
        return;
      }
      // 2. sale transaction (treasury pre-signed after server checks)
      setBusy(`Sign to sell ${c.id} for ${usd(c.bidUsd)} test USDC…`);
      const p2 = await sign("sell", c.id);
      const built = await api<{ transactionBase64: string; blockhash: string; lastValidBlockHeight: number; amountUsdc: string }>(`/api/claims/${c.id}/sell`, { method: "POST", body: JSON.stringify({ wallet, ...p2 }) });
      const bytes = Uint8Array.from(atob(built.transactionBase64), (ch) => ch.charCodeAt(0));
      const signed = await signTransaction(VersionedTransaction.deserialize(bytes));
      setBusy("Settling on Solana…");
      const signature = await connection.sendRawTransaction(signed.serialize(), { skipPreflight: false });
      await connection.confirmTransaction({ signature, blockhash: built.blockhash, lastValidBlockHeight: built.lastValidBlockHeight }, "confirmed");
      const conf = await api<{ signature: string; explorer: string }>(`/api/claims/${c.id}/confirm`, { method: "POST", body: JSON.stringify({ signature }) });
      setSale({ signature: conf.signature, explorer: conf.explorer });
      setStep(4);
    } catch (e) {
      const m = (e as Error).message || "Something went wrong.";
      setError(/reject|cancel|denied/i.test(m) ? "You cancelled in your wallet. Nothing was sent." : m);
    } finally {
      setBusy(null);
    }
  }

  const answers: (string | null)[] = [
    lossWallet ? (demo ? `Demo victim ${lossWallet.slice(0, 4)}…${lossWallet.slice(-4)}` : `${lossWallet.slice(0, 4)}…${lossWallet.slice(-4)}`) : null,
    loss?.totalUsd ? `${usd(Number(loss.totalUsd))} lost` : null,
    offer?.quote ? `${usd(claim?.bidUsd ?? offer.quote.owed.bidUsd)} offered` : null,
    null,
  ];

  const header = (
    <div className="mb-6 pt-10">
      <Link href={`/hack/${hack.id}`} className="text-sm text-violet hover:underline">← {hack.name} recovery outlook</Link>
      <h1 className="mt-2 t-h1">Sell your {hack.name} claim</h1>
      <p className="mt-2 text-text-muted">Four short steps. Nothing is sent until you sign.</p>
    </div>
  );

  return (
    <div className="pb-10">
      {header}
      <div className="lg:grid lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-16">
      <Docket step={step} answers={answers} />
      <div className="min-w-0">
      <div aria-live="polite">{busy && <p className="mb-6 flex items-center gap-3 border-l-2 border-mint py-1 pl-4 text-sm text-text-muted" role="status"><span aria-hidden className="h-1.5 w-1.5 animate-pulse rounded-full bg-mint" />{busy}</p>}</div>

      {step === 1 && (
        <section>
          <Question n={1} title="Whose loss are we pricing?" hint="Your wallet receives the claim and the payout. Signing only proves it's yours; it never moves funds on its own." />
          <div className="flex flex-wrap items-center gap-4 border-t border-ink/10 py-5">
            <span className="w-6 font-display text-lg italic text-text-faint">↳</span>
            <span className="flex-1 text-text-muted">{wallet ? "Wallet connected" : "First, connect a wallet"}</span>
            <WalletButton />
          </div>
          <fieldset className="border-t border-ink/10">
            <legend className="sr-only">Whose loss?</legend>
            <Choice letter="a." checked={mode === "own"} onSelect={() => setMode("own")} title={<span className="font-medium">My wallet was hit</span>}>
              <span className="mt-1 block text-sm text-text-muted">
                {hack.lossMode === "wallet_drain"
                  ? "We trace what left it to the attacker during the hack."
                  : `We read your official ${hack.recoveryToken?.symbol ?? "recovery"} claim.`}
              </span>
            </Choice>
            {demos.length > 0 && (
              <Choice letter="b." checked={mode === "demo"} onSelect={() => setMode("demo")} title={<><span className="font-medium">Use a real victim&apos;s public loss</span> <StatusPill kind="estimate">Demo</StatusPill></>}>
                <span className="mt-1 block text-sm text-text-muted">No hacked wallet? Try it with a public one. Your claim is labelled DEMO.</span>
                {mode === "demo" && (
                  <select value={demoWallet} onChange={(e) => setDemoWallet(e.target.value)} aria-label="Demo victim wallet" className="mt-3 w-full max-w-md border-0 border-b border-ink/30 bg-transparent px-0 py-2 font-mono text-sm focus:border-ink focus:ring-0">
                    {demos.map((d) => (
                      <option key={d.wallet} value={d.wallet}>{d.label} · {d.wallet.slice(0, 4)}…{d.wallet.slice(-4)}</option>
                    ))}
                  </select>
                )}
              </Choice>
            )}
          </fieldset>
          {error && <ErrorBox msg={error} />}
          <div className="mt-8 flex flex-wrap items-center gap-4">
            <Button onClick={loadLoss} disabled={!wallet || !lossWallet || Boolean(busy)} aria-disabled={!wallet || Boolean(busy)}>
              Check the loss →
            </Button>
            {!wallet && <p className="text-sm text-text-faint">Connect a wallet first.</p>}
          </div>
        </section>
      )}

      {step === 2 && loss && (
        <div className="space-y-6">
          <Ticket hackName={`${hack.name} hack`} date={hack.date} chain={hack.chain} claimId={demo ? "DEMO · not yet minted" : "Not yet minted"} loss={usd(loss.totalUsd === null ? null : Number(loss.totalUsd))} offer="Next step" offerLabel="Owed's offer" caption={demo ? "Demo — a real public victim's loss" : "Your Claim Passport"} />
          <section>
            <Question n={2} title="Here's what was taken." hint={<>Each asset is priced at the minute of the hack with CoinGecko data. Wallet <AddressMono address={loss.wallet} href={`https://solscan.io/account/${loss.wallet}`} /> {demo && <StatusPill kind="estimate">Demo victim</StatusPill>}</>} />
            <div className="overflow-x-auto border-t border-ink/10">
              <table className="w-full min-w-[620px] text-left text-sm tabular-nums">
                <thead className="text-xs text-text-muted">
                  <tr>
                    <th scope="col" className="px-4 py-2 font-medium">Asset</th>
                    <th scope="col" className="px-4 py-2 text-right font-medium">Amount</th>
                    <th scope="col" className="px-4 py-2 font-medium">Price at the hack</th>
                    <th scope="col" className="px-4 py-2 text-right font-medium">USD value</th>
                  </tr>
                </thead>
                <tbody>
                  {loss.assets.map((a, i) => (
                    <tr key={i} className="border-t border-ink/10">
                      <td className="px-4 py-2.5">{a.symbol}</td>
                      <td className="px-4 py-2.5 text-right font-mono">{Number(a.amount).toLocaleString("en-US", { maximumFractionDigits: 6 })}</td>
                      <td className="px-4 py-2.5">
                        {a.priceUsdAtHack === null ? <span className="text-text-faint">Unavailable</span> : <>{tokenPrice(Number(a.priceUsdAtHack))}</>}
                        <div className="text-xs text-text-faint">{a.priceTime ? `${utcDate(a.priceTime)} ${utcTime(a.priceTime)} · ` : ""}{a.priceSource.split(" · ")[0]}</div>
                      </td>
                      <td className="px-4 py-2.5 text-right">{a.valueUsd === null ? <span className="text-text-faint">Unavailable</span> : usd(Number(a.valueUsd))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-baseline gap-3 border-y-2 border-ink py-4">
              <span className="font-medium">Verified loss</span>
              <span aria-hidden className="mb-1 flex-1 border-b border-dotted border-ink/25" />
              <span className="t-figure-lg text-coral">{loss.totalUsd === null ? "Unavailable" : usd(Number(loss.totalUsd))}</span>
            </div>
            <ul className="mt-3 space-y-1 text-sm">
              {loss.sourceTxs.map((t) => (
                <li key={t.signature} className="text-text-muted">{t.note}: <ExtLink href={t.explorer}>{t.signature.slice(0, 8)}…</ExtLink></li>
              ))}
            </ul>
            {loss.warnings.length > 0 && (
              <div className="mt-4 border-l-2 border-amber py-1 pl-4 text-sm text-amber">
                <ul className="list-disc space-y-1 pl-4">{loss.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
              </div>
            )}
            <CoinGeckoAttribution time={loss.computedAt} className="mt-4" />
            {error && <ErrorBox msg={error} />}
            <div className="mt-8 flex flex-wrap gap-3">
              <Button onClick={loadOffer} disabled={!loss.totalUsd || Boolean(busy)}>See my offer →</Button>
              <Button variant="ghost" onClick={() => { setStep(1); setError(null); }}>Back</Button>
            </div>
            {!loss.totalUsd && <p className="mt-2 text-sm text-text-muted">No priced loss found for this wallet, so there&apos;s nothing to sell.{hack.recoveryToken && <> Affected users claim {hack.recoveryToken.symbol} first: <ExtLink href={hack.recoveryToken.claimUrl}>official claim portal</ExtLink>.</>}</p>}
          </section>
        </div>
      )}

      {step === 3 && offer && (
        <div className="space-y-6">
          <section>
            <Question n={3} title="Your three ways out." hint={<>For a claim of <strong className="text-text">{usd(offer.claimUsd)}</strong>. Compare them side by side; you choose.{offer.heldNote && <span className="text-amber"> {offer.heldNote}</span>}</>} />
            {!offer.quote ? (
              <ErrorBox msg="No sellable claim left for this wallet." />
            ) : (
              <>
                <div className="border-t-2 border-ink">
                  <LedgerRow strong label="Owed pays you now" figure={usd(offer.quote.owed.bidUsd)} note="One Solana transaction, about 60 seconds. You give up future recoveries on this claim." />
                  <LedgerRow
                    label={<span className="inline-flex items-center gap-2">Sell on the DEX yourself <StatusPill kind="estimate" /></span>}
                    figure={offer.quote.dex ? usd(offer.quote.dex.proceedsUsd) : "—"}
                    note={offer.quote.dex ? `${offer.quote.dex.priceImpactPct.toFixed(1)}% lost to slippage on thin pools.` : hack.recoveryToken ? "No active pools to sell into." : "No recovery token trades for this incident, so Owed is the only exit."}
                  />
                  <LedgerRow
                    label={<span className="inline-flex items-center gap-2">Wait for the recovery <StatusPill kind="assumption" /></span>}
                    figure={`${usd(offer.quote.hold.lowUsd)} – ${usd(offer.quote.hold.highUsd)}`}
                    note={<>From &ldquo;nothing more is recovered&rdquo; to &ldquo;everything is&rdquo;. Could take years.{offer.quote.redeemNowUsd !== null && <> Redeeming today: {usd(offer.quote.redeemNowUsd)}.</>}</>}
                  />
                </div>
                {offer.quote.dex && offer.quote.dex.proceedsUsd > offer.quote.owed.bidUsd && (
                  <p className="mt-6 border-l-2 border-amber py-1 pl-4 text-sm text-text">
                    <strong>Honest tip:</strong> at your size, selling your {hack.recoveryToken?.symbol ?? "recovery"} tokens on the DEX pays about{" "}
                    {usd(offer.quote.dex.proceedsUsd - offer.quote.owed.bidUsd)} more than Owed right now. Owed&apos;s offer wins on large claims that the
                    thin pools can&apos;t absorb, and on incidents with no recovery token. You can also list your claim at your own price.
                  </p>
                )}
                <details className="mt-6 border-b border-ink/10 pb-4 text-sm">
                  <summary className="cursor-pointer font-semibold">How we priced this</summary>
                  <ul className="mt-3 space-y-1 text-text-muted">
                    <li>Expected recovery (recovered + pledged + frozen + stolen funds still visible, weighted by Owed&apos;s assumptions): <strong className="text-text">{pct(offer.quote.owed.expectedRate * 100, false)}</strong></li>
                    <li>Market price per $1 of claim: <strong className="text-text">{offer.quote.owed.marketRate === null ? "no market" : `${(offer.quote.owed.marketRate * 100).toFixed(2)}¢`}</strong></li>
                    <li>Fair value blend: <strong className="text-text">{pct(offer.quote.owed.fairRate * 100, false)}</strong> → Owed bids <strong className="text-mint">{pct(offer.quote.owed.bidRate * 100, false)}</strong> (limited by: {offer.quote.owed.limitedBy})</li>
                    <li>Assumptions: {Object.entries(offer.quote.owed.assumptions).map(([k, v]) => `${k} ${v}`).join(" · ")}</li>
                    {[...offer.quote.owed.warnings, ...offer.quote.notes].map((n) => <li key={n}>{n}</li>)}
                    {offer.quote.dex && <li>{offer.quote.dex.model}</li>}
                  </ul>
                  <Link href={`/hack/${hack.id}`} className="mt-2 inline-block text-violet hover:underline">Every input and source on the recovery outlook →</Link>
                </details>
                <CoinGeckoAttribution time={offer.generatedAt} className="mt-3" />
                {hack.recoveryToken && <GeckoTerminalAttribution time={offer.generatedAt} />}
                {claim && <p className="mt-4 text-sm">Your claim <span className="font-mono">{claim.id}</span> is minted with a locked offer of <strong className="text-mint">{usd(claim.bidUsd)}</strong>. {claim.mintExplorer && <ExtLink href={claim.mintExplorer}>View mint tx</ExtLink>}</p>}
                {error && <ErrorBox msg={error} />}
                <div className="mt-8 flex flex-wrap gap-3">
                  <Button onClick={accept} disabled={Boolean(busy)} className="w-full sm:w-auto">
                    Accept {usd(claim?.bidUsd ?? offer.quote.owed.bidUsd)} now
                  </Button>
                  <Button variant="ghost" onClick={listInstead} disabled={Boolean(busy)}>List it instead</Button>
                  <Button variant="ghost" onClick={() => { setStep(2); setError(null); }}>Back</Button>
                </div>
                <p className="mt-3 text-xs text-text-muted">List it: set your own price and wait for a buyer.</p>
                <p className="mt-1 text-xs text-text-faint">Not financial advice · test USDC on devnet · not a legal transfer of claims · offer locks when your claim is minted.</p>
              </>
            )}
          </section>
        </div>
      )}

      {step === 4 && claim && (
        <div className="space-y-6">
          <Ticket hackName={`${hack.name} hack`} date={hack.date} chain={hack.chain} claimId={claim.id} loss={usd(claim.verifiedLossUsd)} offer={usd(claim.bidUsd)} offerLabel="Owed paid you" caption={claim.demo ? "Demo claim" : "Your claim"} pqSigned={claim.pqSigned} paid />
          <section className="border-t-2 border-ink pt-8">
            <h2 className="t-h2">Paid. The waiting is our problem now.</h2>
            <p className="mt-3 t-figure-lg text-mint">+<CountUp value={claim.bidUsd} /> <span className="text-xl">test USDC</span></p>
            <ul className="mt-4 space-y-1 text-sm text-text-muted">
              {sale && <li>Sale (claim token → Owed, USDC → you, one transaction): <ExtLink href={sale.explorer}>View tx</ExtLink></li>}
              {claim.mintExplorer && <li>Claim token minted: <ExtLink href={claim.mintExplorer}>View tx</ExtLink></li>}
              <li>Claim Passport <span className="font-mono">{claim.passportId}</span>{claim.pqSigned ? ", post-quantum signed and recorded on Solana" : ""}: <Link href={`/verify/${claim.passportId}`} className="text-violet hover:underline">Verify my passport</Link></li>
            </ul>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button
                variant="ghost"
                onClick={() => navigator.clipboard?.writeText(`I just sold my ${hack.name} hack claim on Owed for ${usd(claim.bidUsd)} (devnet demo). Loss verified and priced with CoinGecko data, settled on Solana.`)}
              >
                Copy my story
              </Button>
              <Link href="/" className="inline-flex h-12 items-center px-2 text-violet hover:underline">Back to incidents</Link>
            </div>
          </section>
        </div>
      )}
      </div>
      </div>
    </div>
  );
}
