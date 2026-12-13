"use client";
/**
 * Runs every check IN THE VISITOR'S BROWSER (nothing here trusts Owed's server):
 *  1. recompute SHA-256 of the canonical passport body → must equal the stored hash / id
 *  2. the signing key must be Owed's published Falcon-512 key
 *  3. Falcon-512 signature over "owed:passport:v1:<hash>" must verify
 *  4. a Solana devnet transaction signed by Owed's treasury must carry exactly that memo
 * "Try to tamper" edits the body locally and re-runs everything, so a judge can watch it fail.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { Connection } from "@solana/web3.js";
import { canonicalize, passportHash } from "@/lib/passport/canonical";
import { anchorMemo, fromB64, publicKeyId, verifyPassportSignature } from "@/lib/passport/pq";
import type { PassportBody, PassportRecord } from "@/lib/passport/types";
import type { OwedKeyInfo } from "@/lib/passport/publicKeyInfo";
import { Button, Card, CardTitle, CoinGeckoAttribution, ExtLink, StatusPill } from "@/components/ui";
import { tokenPrice, usd, utcDate, utcTime } from "@/lib/format";

type State = "checking" | "pass" | "fail" | "pending";
interface CheckRow { label: string; state: State; detail: string }

const RPC = process.env.NEXT_PUBLIC_SOLANA_RPC_URL || "https://api.devnet.solana.com";
const explorer = (sig: string) => `https://explorer.solana.com/tx/${sig}?cluster=devnet`;

/** Fetch the anchor tx once per signature (tampering doesn't change what's on-chain, only what we compare it to). */
/** `offline` = we couldn't ask the chain (RPC busy/down) → "can't check yet", never "invalid". */
async function readAnchor(sig: string, signer: string, memoProgram: string): Promise<{ memo: string | null; time: number | null; error?: string; offline?: boolean }> {
  try {
    const tx = await new Connection(RPC, "confirmed").getParsedTransaction(sig, { maxSupportedTransactionVersion: 0 });
    if (!tx) return { memo: null, time: null, offline: true, error: "transaction not found on this devnet RPC" }; // never "valid", but not proof of forgery either
    if (tx.meta?.err) return { memo: null, time: null, error: "transaction failed on-chain" };
    const payer = tx.transaction.message.accountKeys[0];
    if (!payer?.signer || payer.pubkey.toBase58() !== signer) return { memo: null, time: null, error: "not signed by Owed's treasury" };
    const ix = tx.transaction.message.instructions.find((i) => i.programId.toBase58() === memoProgram);
    const memo = ix && "parsed" in ix && typeof ix.parsed === "string" ? ix.parsed : null;
    return { memo, time: tx.blockTime ?? null, error: memo ? undefined : "no memo in transaction" };
  } catch (e) {
    return { memo: null, time: null, offline: true, error: e instanceof Error ? e.message.slice(0, 120) : "devnet RPC unreachable" };
  }
}

export function VerifyPassport({ record, keyInfo, hackName }: { record: PassportRecord; keyInfo: OwedKeyInfo; hackName: string | null }) {
  const [body, setBody] = useState<PassportBody>(record.body);
  const tampered = body !== record.body;
  const [checks, setChecks] = useState<CheckRow[] | null>(null);
  const [anchor, setAnchor] = useState<Awaited<ReturnType<typeof readAnchor>> | null>(null);

  useEffect(() => {
    if (!record.anchor) return;
    let live = true;
    readAnchor(record.anchor.signature, keyInfo.anchor.signer, keyInfo.anchor.memoProgram).then((a) => live && setAnchor(a));
    return () => {
      live = false;
    };
  }, [record.anchor, keyInfo.anchor.signer, keyInfo.anchor.memoProgram]);

  const run = useCallback(async () => {
    const hash = await passportHash(body);
    const hashOk = hash === record.hash && record.id === `PP-${hash.slice(0, 16)}`;
    const pubId = await publicKeyId(fromB64(keyInfo.publicKey));
    const keyOk = !!record.pq && pubId === keyInfo.keyId && record.pq.publicKeyId === keyInfo.keyId;
    const sigOk = !!record.pq && verifyPassportSignature(hash, record.pq.signature, keyInfo.publicKey);
    const rows: CheckRow[] = [
      {
        label: "Fingerprint matches the passport",
        state: hashOk ? "pass" : "fail",
        detail: hashOk ? `SHA-256 recomputed in your browser: ${hash.slice(0, 16)}…` : `Recomputed ${hash.slice(0, 16)}… but the passport says ${record.hash.slice(0, 16)}… — the contents were changed.`,
      },
      {
        label: "Signed with Owed's published key",
        state: !record.pq ? "pending" : keyOk ? "pass" : "fail",
        detail: !record.pq ? "Signature pending." : keyOk ? `Falcon-512 key id ${keyInfo.keyId} (same as /.well-known/owed-pq-key.json and the README).` : "The signature names a different key.",
      },
      {
        label: "Post-quantum signature is valid",
        state: !record.pq ? "pending" : sigOk ? "pass" : "fail",
        detail: !record.pq ? "Signature pending." : sigOk ? "Falcon-512 verified in your browser." : "Falcon-512 signature does NOT match these contents.",
      },
    ];
    if (!record.anchor) rows.push({ label: "Recorded on Solana", state: "pending", detail: "On-chain anchor pending." });
    else if (!anchor) rows.push({ label: "Recorded on Solana", state: "checking", detail: "Reading the devnet transaction…" });
    else {
      const ok = !anchor.error && anchor.memo === anchorMemo(hash);
      rows.push({
        label: "Recorded on Solana",
        state: anchor.offline ? "pending" : ok ? "pass" : "fail",
        detail: anchor.offline
          ? `Couldn't reach Solana devnet right now (${anchor.error}). Reload to try again, or open the transaction below.`
          : anchor.error
          ? `Couldn't confirm: ${anchor.error}.`
          : ok
            ? `Devnet memo by Owed's treasury${anchor.time ? `, ${utcDate(new Date(anchor.time * 1000).toISOString())} ${utcTime(new Date(anchor.time * 1000).toISOString())}` : ""}, holds this exact fingerprint.`
            : "The on-chain memo holds a different fingerprint.",
      });
    }
    setChecks(rows);
  }, [body, record, keyInfo, anchor]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- async verification result, recomputed when inputs change
    void run();
  }, [run]);

  const verdict: State = !checks ? "checking" : checks.some((c) => c.state === "fail") ? "fail" : checks.some((c) => c.state !== "pass") ? "pending" : "pass";
  const canonical = useMemo(() => canonicalize(body), [body]);

  const tamper = () => {
    const bump = (v: string | null) => (v === null ? v : (Number(v) * 10).toFixed(2));
    setBody({ ...record.body, total_usd: bump(record.body.total_usd)!, assets: record.body.assets.map((a, i) => (i === 0 ? { ...a, value_usd: bump(a.value_usd) } : a)) });
  };

  const download = () => {
    const blob = new Blob([JSON.stringify(record, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${record.id}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.1fr_1fr] [&>*]:min-w-0">
      <div className="space-y-6">
        <Card raised aria-live="polite">
          <div className="flex flex-wrap items-center gap-3">
            <VerdictBadge state={verdict} />
            {tampered && <StatusPill kind="loss">Tampered copy (local only)</StatusPill>}
          </div>
          <p className="mt-3 text-text-muted">
            {verdict === "pass" && "This Claim Passport is exactly what Owed signed and recorded on Solana. Nobody — including Owed — has changed it since."}
            {verdict === "fail" && "These contents do not match what Owed signed. Do not trust this copy."}
            {verdict === "pending" && "The contents match, but some proofs are still pending."}
            {verdict === "checking" && "Checking in your browser…"}
          </p>
          <ul className="mt-5 space-y-3">
            {(checks ?? []).map((c) => (
              <li key={c.label} className="flex gap-3">
                <Mark state={c.state} />
                <div>
                  <div className="font-medium">{c.label}</div>
                  <div className="text-sm text-text-muted break-words">{c.detail}</div>
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-6 flex flex-wrap gap-3">
            {tampered ? (
              <Button variant="ghost" onClick={() => setBody(record.body)}>Reset to the real passport</Button>
            ) : (
              <Button variant="secondary" onClick={tamper}>Try to tamper: make the loss 10× bigger</Button>
            )}
            <Button variant="ghost" onClick={download}>Download passport (JSON)</Button>
          </div>
          {record.anchor && (
            <p className="mt-4 text-sm">
              <ExtLink href={explorer(record.anchor.signature)}>See the anchor transaction on Solana Explorer</ExtLink>
            </p>
          )}
        </Card>

        <Card>
          <CardTitle aside={<StatusPill kind="pq" />}>Why this matters</CardTitle>
          <p className="text-text-muted">
            Claims can take years to pay out, so the proof has to outlive today&apos;s cryptography. Each Claim Passport is signed with
            Falcon-512, a post-quantum signature scheme, and its fingerprint is written on Solana. The Claim Passport is post-quantum signed;
            the claim token itself uses Solana&apos;s normal signatures.
          </p>
        </Card>
      </div>

      <div className="space-y-6">
        <Card>
          <CardTitle aside={tampered ? <StatusPill kind="loss">Edited</StatusPill> : <StatusPill kind="verified">As signed</StatusPill>}>What the passport says</CardTitle>
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
            <dt className="text-text-muted">Incident</dt><dd>{hackName ?? body.hack_id} <span className="font-mono text-xs text-text-muted">({body.hack_id})</span></dd>
            <dt className="text-text-muted">Wallet</dt><dd className="font-mono break-all">{body.claimant_wallet}</dd>
            <dt className="text-text-muted">Evidence</dt><dd>{body.evidence_tier === "protocol_verified" ? "Protocol-verified (recovery token issued)" : "Traced on-chain"}</dd>
            <dt className="text-text-muted">Verified loss</dt><dd className={`t-h3 ${tampered ? "text-coral" : "text-text"}`}>{usd(Number(body.total_usd))}</dd>
            <dt className="text-text-muted">Created</dt><dd>{utcDate(body.created_at)} {utcTime(body.created_at)}</dd>
          </dl>
          <div className="mt-5 overflow-x-auto"><table className="w-full min-w-[440px] text-sm">
            <caption className="sr-only">Assets in the passport</caption>
            <thead className="text-left text-text-muted"><tr><th className="py-1 font-normal">Asset</th><th className="py-1 font-normal">Amount</th><th className="py-1 font-normal">Price at hack</th><th className="py-1 text-right font-normal">Value</th></tr></thead>
            <tbody>
              {body.assets.map((a, i) => (
                <tr key={`${a.mint}-${i}`} className="border-t border-line">
                  <td className="py-2 pr-3">{a.symbol}</td>
                  <td className="py-2 pr-3 font-mono whitespace-nowrap">{Number(a.amount).toLocaleString("en-US", { maximumFractionDigits: 6 })}</td>
                  <td className="py-2">{a.price_usd_at_hack === null ? "Unavailable" : tokenPrice(Number(a.price_usd_at_hack))}<div className="text-xs text-text-muted">{a.price_source}</div></td>
                  <td className="py-2 text-right">{a.value_usd === null ? "Unavailable" : usd(Number(a.value_usd))}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
          <p className="mt-3 text-xs text-text-muted">
            Prices at the hack minute. Loss evidence: {body.source_txs.length} source transaction{body.source_txs.length === 1 ? "" : "s"}
            {body.source_txs.slice(0, 3).map((t) => (
              <span key={t.signature}>
                {" · "}
                {t.network === "solana" ? (
                  <ExtLink href={`https://explorer.solana.com/tx/${t.signature}`}>{`${t.signature.slice(0, 6)}…${t.signature.slice(-4)}`}</ExtLink>
                ) : (
                  <span className="font-mono">{`${t.network}:${t.signature.slice(0, 8)}…`}</span>
                )}
              </span>
            ))}
            {body.source_txs.length > 3 && ` and ${body.source_txs.length - 3} more`}.
          </p>
          <CoinGeckoAttribution className="mt-1" />
        </Card>
        <details className="rounded-2xl border border-line bg-surface p-6">
          <summary className="cursor-pointer font-medium">Exact bytes that were hashed (canonical JSON)</summary>
          <pre className="mt-3 max-h-72 overflow-auto whitespace-pre-wrap break-all font-mono text-xs text-text-muted">{canonical}</pre>
        </details>
      </div>
    </div>
  );
}

function VerdictBadge({ state }: { state: State }) {
  const map = {
    pass: ["Valid", "text-mint border-mint"],
    fail: ["Invalid", "text-coral border-coral"],
    pending: ["Partly verified", "text-amber border-amber"],
    checking: ["Checking…", "text-text-muted border-line"],
  } as const;
  const [label, cls] = map[state];
  return <span className={`rounded-full border-2 px-4 py-1 t-h2 ${cls}`}>{label}</span>;
}

function Mark({ state }: { state: State }) {
  const map = { pass: ["✓", "text-mint", "passed"], fail: ["✕", "text-coral", "failed"], pending: ["…", "text-amber", "pending"], checking: ["…", "text-text-muted", "checking"] } as const;
  const [sym, cls, sr] = map[state];
  return (
    <span className={`mt-0.5 w-5 shrink-0 text-center font-bold ${cls}`} aria-hidden={false}>
      <span aria-hidden>{sym}</span>
      <span className="sr-only">{sr}</span>
    </span>
  );
}
