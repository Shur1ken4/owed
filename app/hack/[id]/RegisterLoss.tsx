"use client";
/**
 * "Register your loss" for incidents where instant offers aren't open yet (no published snapshot / claim token).
 * The wallet signs a short message bound to this incident, so nobody can register someone else's wallet.
 * Self-reported: Owed reviews it and gets in touch when offers open. Nothing is priced or minted here.
 */
import { base58 } from "@metaplex-foundation/umi/serializers";
import { useWallet } from "@solana/wallet-adapter-react";
import { useCallback, useEffect, useState } from "react";
import { Button, StatusPill } from "@/components/ui";
import { WalletButton } from "@/components/WalletButton";
import { shortAddr, usd } from "@/lib/format";
import { proofMessage } from "@/lib/solana/proofMessage";

interface Summary {
  wallets: number;
  reportedUsd: number;
}

const input =
  "mt-1 h-11 w-full rounded-xl border border-ink/15 bg-surface/60 px-3 text-text placeholder:text-text-faint focus-visible:outline-2 focus-visible:outline-violet";

export function RegisterLoss({ hackId, hackName }: { hackId: string; hackName: string }) {
  const { publicKey, signMessage } = useWallet();
  const wallet = publicKey?.toBase58() ?? null;
  const [loss, setLoss] = useState("");
  const [contact, setContact] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ updated: boolean } | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);

  useEffect(() => {
    let live = true;
    fetch(`/api/interest?hack=${hackId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((s) => live && s && setSummary(s))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [hackId]);

  const sign = useCallback(async () => {
    if (!wallet || !signMessage) throw new Error("This wallet can't sign messages. Try Phantom or Solflare.");
    const message = proofMessage("register", `hack:${hackId}`, wallet, Date.now());
    return { message, signature: base58.deserialize(await signMessage(new TextEncoder().encode(message)))[0] };
  }, [wallet, signMessage, hackId]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!wallet || !signMessage) return setError("This wallet can't sign messages. Try Phantom or Solflare.");
    const lossUsd = loss.trim() === "" ? null : Number(loss.replace(/[$,\s]/g, ""));
    if (lossUsd !== null && !(lossUsd > 0)) return setError("Enter roughly how much you lost in US dollars, or leave it empty.");
    setBusy(true);
    setError(null);
    try {
      const { message, signature } = await sign();
      const r = await fetch("/api/interest", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ hackId, wallet, lossUsd, contact: contact.trim() || null, message, signature }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || `Request failed (${r.status})`);
      setDone({ updated: j.updated });
      setSummary(j.summary);
    } catch (err) {
      const m = (err as Error).message;
      setError(/reject|cancel|denied/i.test(m) ? "You cancelled in your wallet. Nothing was sent." : m);
    } finally {
      setBusy(false);
    }
  }

  const count = summary && summary.wallets > 0 && (
    <p className="mt-4 text-xs text-text-faint">
      {summary.wallets} {summary.wallets === 1 ? "wallet has" : "wallets have"} registered
      {summary.reportedUsd > 0 && <> · {usd(summary.reportedUsd, { compact: true })} reported</>} <StatusPill kind="unverified">Self-reported</StatusPill>
    </p>
  );

  if (done) {
    return (
      <div id="register" className="mt-4">
        <p className="font-semibold text-mint">{done.updated ? "Your registration is updated." : "You're on the list."}</p>
        <p className="mt-1 text-sm text-text-muted">
          Status: <StatusPill kind="estimate">In review</StatusPill> Wallet {wallet && <span className="font-mono">{shortAddr(wallet)}</span>}. When {hackName} publishes who lost what,
          we price your claim and you get the first offer.
        </p>
        {count}
      </div>
    );
  }

  // Not connected: no <form> here, because the wallet picker is a <dialog> with its own form (forms can't nest).
  if (!wallet)
    return (
      <div id="register" className="mt-4 space-y-3">
        <WalletButton big />
        <p className="text-xs text-text-faint">Connect the wallet that had money in {hackName}.</p>
        {error && <p className="text-sm text-coral">{error}</p>}
        {count}
      </div>
    );

  return (
    <form id="register" onSubmit={submit} className="mt-4 space-y-3">
      <p className="text-sm text-text-muted">
        Wallet <span className="font-mono">{shortAddr(wallet)}</span>
      </p>
      <label className="block text-sm font-medium">
        Roughly how much did you lose? <span className="font-normal text-text-faint">(optional, US$)</span>
        <input className={input} inputMode="decimal" placeholder="e.g. 2,500" value={loss} onChange={(e) => setLoss(e.target.value)} maxLength={16} />
      </label>
      <label className="block text-sm font-medium">
        X or Telegram handle <span className="font-normal text-text-faint">(optional, so we can reach you)</span>
        <input className={input} placeholder="@yourname" value={contact} onChange={(e) => setContact(e.target.value)} maxLength={33} autoComplete="off" />
      </label>
      <Button type="submit" full disabled={busy}>
        {busy ? "Check your wallet…" : "Register my loss"}
      </Button>
      <p className="text-xs text-text-faint">You sign a message to prove the wallet is yours. No transaction, nothing leaves your wallet.</p>
      {error && <p className="text-sm text-coral">{error}</p>}
      {count}
    </form>
  );
}
