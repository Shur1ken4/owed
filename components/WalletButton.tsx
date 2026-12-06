"use client";
import { WalletReadyState } from "@solana/wallet-adapter-base";
import { useWallet } from "@solana/wallet-adapter-react";
import { useRef, useState } from "react";
import { shortAddr } from "@/lib/format";

/** Connect button + accessible wallet picker (native <dialog>: Escape closes, focus is trapped). */
export function WalletButton({ big = false }: { big?: boolean }) {
  const { wallets, select, disconnect, publicKey, connecting } = useWallet();
  const ref = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false); // wallet list renders only when opened: browser-detected wallets differ from the server render

  // WalletProvider has autoConnect on: selecting a wallet connects it; once connected this component
  // renders the address button instead, which unmounts (closes) the picker.

  const installed = wallets.filter((w) => w.readyState === WalletReadyState.Installed || w.readyState === WalletReadyState.Loadable);
  const cls = big
    ? "inline-flex h-12 w-full items-center justify-center rounded-[14px] bg-mint px-5 font-semibold text-ink hover:bg-[#62f5b3]"
    : "inline-flex h-10 items-center rounded-[14px] border border-line px-4 text-sm font-semibold text-text hover:bg-surface-2";

  if (publicKey) {
    return (
      <button type="button" onClick={() => disconnect()} className={`${cls} focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet`} title="Disconnect">
        <span className="font-mono">{shortAddr(publicKey.toBase58())}</span>
        <span className="sr-only"> connected — click to disconnect</span>
      </button>
    );
  }

  return (
    <>
      <button type="button" onClick={() => { setError(null); setOpen(true); ref.current?.showModal(); }} className={`${cls} focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet`}>
        {connecting ? "Connecting…" : "Connect wallet"}
      </button>
      <dialog ref={ref} onClose={() => setOpen(false)} className="m-auto w-[min(92vw,420px)] rounded-[20px] border border-line bg-surface p-6 text-text backdrop:bg-ink/80" aria-labelledby="wallet-title">
        <h2 id="wallet-title" className="font-display text-xl font-bold">Connect a Solana wallet</h2>
        <p className="mt-1 text-sm text-text-muted">Owed runs on devnet. Signing proves you own the wallet — it can&apos;t move your funds.</p>
        {open && <ul className="mt-5 space-y-2">
          {installed.every((w) => w.adapter.name.startsWith("Devnet test wallet")) && (
            <li className="rounded-[14px] bg-surface-2 p-4 text-sm text-text-muted">
              No browser wallet found. Use the devnet test wallet below, or install{" "}
              <a className="text-violet underline" href="https://phantom.com/download" target="_blank" rel="noopener noreferrer">Phantom</a> or{" "}
              <a className="text-violet underline" href="https://solflare.com/download" target="_blank" rel="noopener noreferrer">Solflare</a>, then reload.
            </li>
          )}
          {installed.map((w) => (
            <li key={w.adapter.name}>
              <button
                type="button"
                onClick={() => { setError(null); select(w.adapter.name); }}
                className="flex w-full items-center gap-3 rounded-[14px] border border-line bg-surface-2 px-4 py-3 text-left font-semibold hover:border-violet focus-visible:outline-2 focus-visible:outline-violet"
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- icon is a data: URL supplied by the wallet */}
                <img src={w.adapter.icon} alt="" width={28} height={28} className="rounded-md" />
                <span>
                  {w.adapter.name}
                  {w.adapter.name.startsWith("Devnet test wallet") && <span className="block text-xs font-normal text-text-muted">Throwaway key kept in this browser. Devnet only — never send real funds.</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>}
        {error && <p className="mt-4 text-sm text-coral" role="alert">{error}</p>}
        <form method="dialog" className="mt-5 text-right">
          <button className="text-sm text-text-muted hover:text-text">Close</button>
        </form>
      </dialog>
    </>
  );
}
