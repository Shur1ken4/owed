"use client";
import { ConnectionProvider, WalletProvider } from "@solana/wallet-adapter-react";
import { useMemo, type ReactNode } from "react";
import { DevnetTestWalletAdapter } from "./devnetTestWallet";

/**
 * Devnet only. Real wallets are discovered through the Wallet Standard (Phantom, Solflare, Backpack…) — no per-wallet
 * packages. Plus a labelled throwaway "Devnet test wallet" for people without one.
 */
export const DEVNET_RPC = process.env.NEXT_PUBLIC_SOLANA_RPC_URL || "https://api.devnet.solana.com";

export function WalletProviders({ children }: { children: ReactNode }) {
  const wallets = useMemo(() => [new DevnetTestWalletAdapter()], []);
  return (
    <ConnectionProvider endpoint={DEVNET_RPC} config={{ commitment: "confirmed" }}>
      <WalletProvider wallets={wallets} autoConnect>
        {children}
      </WalletProvider>
    </ConnectionProvider>
  );
}
