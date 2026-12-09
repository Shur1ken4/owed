"use client";
/**
 * Actions on a public claim page. Buying uses the SAME Solana Action endpoint a Blink uses (POST {account}),
 * so the site and the Blink run one code path. Amounts never come from the browser.
 */
import { base58 } from "@metaplex-foundation/umi/serializers";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { VersionedTransaction } from "@solana/web3.js";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useState } from "react";
import { Button, ExtLink } from "@/components/ui";
import { WalletButton } from "@/components/WalletButton";
import { usd } from "@/lib/format";
import { MARKET_FEE_PCT, buyerFeeUsd, buyerTotalUsd } from "@/lib/pricing/fee";
import { proofMessage, type ProofAction } from "@/lib/solana/proofMessage";

export interface ClaimView {
  id: string;
  status: "open" | "pending" | "sold" | "listing" | "listed" | "bought";
  seller: string;
  claimUsd: number;
  askUsd: number | null;
  owedBidUsd: number;
  fairValueUsd: number | null;
  hackName: string;
}

async function post<T>(url: string, body: unknown): Promise<T> {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || j.message || `Request failed (${r.status})`);
  return j as T;
}
const cancelled = (m: string) => (/reject|cancel|denied/i.test(m) ? "You cancelled in your wallet. Nothing was sent." : m);

export function ClaimActions({ claim, blinkUrl, actionUrl }: { claim: ClaimView; blinkUrl: string; actionUrl: string }) {
  const { publicKey, signMessage, signTransaction } = useWallet();
  const { connection } = useConnection();
  const router = useRouter();
  const wantList = useSearchParams().get("list") === "1";
  const wallet = publicKey?.toBase58() ?? null;
  const isSeller = wallet === claim.seller;
  const suggested = Math.min(claim.claimUsd, Math.max(1, Math.round(claim.fairValueUsd ?? claim.owedBidUsd)));
  const [ask, setAsk] = useState(String(suggested));
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string; link?: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const proof = useCallback(
    async (action: ProofAction) => {
      if (!wallet || !signMessage) throw new Error("This wallet can't sign messages.");
      const message = proofMessage(action, claim.id, wallet, Date.now());
      return { wallet, message, signature: base58.deserialize(await signMessage(new TextEncoder().encode(message)))[0] };
    },
    [wallet, signMessage, claim.id],
  );

  async function signSend(b64: string): Promise<string> {
    if (!signTransaction) throw new Error("This wallet can't sign transactions.");
    const signed = await signTransaction(VersionedTransaction.deserialize(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))));
    setBusy("Settling on Solana…");
    const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash("confirmed");
    const sig = await connection.sendRawTransaction(signed.serialize());
    const res = await connection.confirmTransaction({ signature: sig, blockhash, lastValidBlockHeight }, "confirmed");
    if (res.value.err) throw new Error("The transaction failed on-chain. Nothing moved.");
    return sig;
  }

  const run = (label: string, fn: () => Promise<{ text: string; link?: string } | void>) => async () => {
    setMsg(null);
    setBusy(label);
    try {
      const r = await fn();
      if (r) setMsg({ ok: true, ...r });
      router.refresh();
    } catch (e) {
      setMsg({ ok: false, text: cancelled((e as Error).message || "Something went wrong.") });
    } finally {
      setBusy(null);
    }
  };

  const buy = run("Preparing your purchase…", async () => {
    const r = await post<{ transaction: string }>(actionUrl, { account: wallet });
    setBusy(`Sign to pay ${usd(buyerTotalUsd(claim.askUsd ?? 0))} test USDC (price + ${MARKET_FEE_PCT}% fee)…`);
    const sig = await signSend(r.transaction);
    await post(`${actionUrl}/done`, { account: wallet, signature: sig });
    return { text: `You bought ${claim.id}. The claim token is in your wallet; the seller was paid in the same transaction.`, link: `https://explorer.solana.com/tx/${sig}?cluster=devnet` };
  });
  const faucet = run("Sending test USDC…", async () => {
    const r = await post<{ message: string }>("/api/actions/faucet", { account: wallet });
    return { text: r.message.replace(/https:\S+/, "").trim(), link: r.message.match(/https:\S+/)?.[0] };
  });
  const list = run("Sign to list your claim…", async () => {
    const askUsd = Number(ask);
    const p = await proof("list");
    const r = await post<{ transactionBase64: string }>(`/api/claims/${claim.id}/list`, { ...p, askUsd });
    setBusy("Sign to move your claim token into Owed's escrow…");
    const sig = await signSend(r.transactionBase64);
    await post(`/api/claims/${claim.id}/list/confirm`, { signature: sig });
    router.replace(`/claim/${claim.id}`);
    return { text: `Listed for ${usd(askUsd)}. Share the Blink below so anyone can buy it.`, link: `https://explorer.solana.com/tx/${sig}?cluster=devnet` };
  });
  const delist = run("Sign to take it off the board…", async () => {
    const r = await post<{ explorer: string }>(`/api/claims/${claim.id}/delist`, await proof("delist"));
    return { text: "Taken off the board. The claim token is back in your wallet.", link: r.explorer };
  });

  const listed = claim.status === "listed";
  const askNum = Number(ask);
  const askOk = Number.isFinite(askNum) && askNum >= 1 && askNum <= claim.claimUsd && Math.round(askNum * 100) === askNum * 100;

  return (
    <div className="space-y-4">
      {!wallet && (claim.status === "listed" || claim.status === "open") && (
        <div className="flex flex-wrap items-center gap-3"><WalletButton /> <span className="text-sm text-text-muted">Connect a devnet wallet to {listed ? "buy" : "act on"} this claim.</span></div>
      )}

      {wallet && listed && !isSeller && (
        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" onClick={buy} disabled={Boolean(busy)}>Buy this claim for {usd(buyerTotalUsd(claim.askUsd ?? 0))}</Button>
          <p className="mt-2 text-sm text-text-muted">
            {usd(claim.askUsd)} to the seller + {usd(buyerFeeUsd(claim.askUsd ?? 0))} Owed fee ({MARKET_FEE_PCT}%, paid by the buyer). Sellers pay no fee.
          </p>
          <Button variant="ghost" onClick={faucet} disabled={Boolean(busy)}>Get 1,000 test USDC (free)</Button>
        </div>
      )}

      {wallet && isSeller && claim.status === "open" && (
        <form
          className={`rounded-xl border p-4 ${wantList ? "border-violet" : "border-line"}`}
          onSubmit={(e) => {
            e.preventDefault();
            if (askOk) void list();
          }}
        >
          <label htmlFor="ask" className="block font-medium">List it: your asking price (test USDC)</label>
          <p className="mt-1 text-sm text-text-muted">
            Owed&apos;s fair-value estimate: {usd(claim.fairValueUsd)} · Owed&apos;s instant offer: {usd(claim.owedBidUsd)} · Maximum: {usd(claim.claimUsd)} (the verified claim).
          </p>
          <div className="mt-3 flex flex-col gap-3 sm:flex-row">
            <input id="ask" inputMode="decimal" value={ask} onChange={(e) => setAsk(e.target.value)} aria-invalid={!askOk}
              className="h-12 rounded-xl border border-line bg-surface px-4 font-mono text-text focus-visible:outline-2 focus-visible:outline-violet sm:w-48" />
            <Button type="submit" variant="secondary" disabled={!askOk || Boolean(busy)}>List for {askOk ? usd(askNum) : "…"}</Button>
          </div>
          <p className="mt-2 text-xs text-text-faint">Your claim token moves into Owed&apos;s escrow until it sells or you take it off the board. Not financial advice.</p>
        </form>
      )}

      {wallet && isSeller && listed && <Button variant="ghost" onClick={delist} disabled={Boolean(busy)}>Take it off the board</Button>}

      {listed && (
        <div className="rounded-xl border border-line p-4">
          <div className="font-medium">Share as a Blink</div>
          <p className="mt-1 text-sm text-text-muted">Anyone can buy this claim straight from the link (Solana Actions, devnet).</p>
          <div className="mt-3 flex flex-wrap gap-3">
            <Button variant="ghost" onClick={() => navigator.clipboard?.writeText(blinkUrl).then(() => setCopied(true))}>{copied ? "Copied" : "Copy Blink link"}</Button>
            <ExtLink href={blinkUrl} className="inline-flex h-12 items-center">Open on dial.to</ExtLink>
          </div>
        </div>
      )}

      <div aria-live="polite">
        {busy && <p role="status" className="rounded-xl bg-surface-2 p-4 text-sm text-text-muted">{busy}</p>}
        {msg && (
          <p role={msg.ok ? "status" : "alert"} className={`rounded-xl border p-4 text-sm ${msg.ok ? "border-mint/50 text-mint" : "border-coral/50 text-coral"}`}>
            {msg.text} {msg.link && <ExtLink href={msg.link}>View tx</ExtLink>}
          </p>
        )}
      </div>
    </div>
  );
}
