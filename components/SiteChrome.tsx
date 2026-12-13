import Link from "next/link";
import { HeaderShell } from "./HeaderShell";
import { Logo } from "./Logo";
import { StatusPill } from "./ui";
import { WalletButton } from "./WalletButton";

const nav = [
  { href: "/board", label: "Buy claims" },
  { href: "/positions", label: "Positions" },
  { href: "/claim/new", label: "Sell a claim" },
  { href: "/verify", label: "Verify" },
];

export function TopBar() {
  return (
    <HeaderShell>
      <div className="mx-auto flex h-16 w-full max-w-[1200px] items-center gap-6 px-4 sm:px-6">
        <Link href="/" className="focus-visible:outline-2 focus-visible:outline-violet" aria-label="Owed home">
          <Logo />
        </Link>
        <nav aria-label="Main" className="hidden gap-7 text-sm font-medium text-text-muted sm:flex">
          {nav.map((n) => (
            <Link key={n.href} href={n.href} className="hover:text-text focus-visible:outline-2 focus-visible:outline-violet">
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-3">
          <StatusPill kind="devnet">Devnet</StatusPill>
          <WalletButton />
        </div>
      </div>
    </HeaderShell>
  );
}

export function Footer() {
  return (
    <footer className="mt-24 border-t border-line">
      <div className="mx-auto grid w-full max-w-[1200px] gap-4 px-4 py-10 text-sm text-text-muted sm:px-6 md:grid-cols-[1fr_auto]">
        <div className="space-y-2">
          <p className="text-text">Devnet demo — test USDC only. Not financial advice. Not a legal transfer of claims.</p>
          <p>Owed never DMs you and never asks for a seed phrase. Hack victims are targeted by fake recovery services: only trust links on this site.</p>
          <p>
            <a href="https://www.coingecko.com/en/api/" target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:underline">
              Powered by CoinGecko API
            </a>{" "}
            ·{" "}
            <a href="https://www.geckoterminal.com" target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:underline">
              On-chain data provided by GeckoTerminal
            </a>
          </p>
        </div>
        <div className="flex gap-5 md:justify-end">
          <a href="https://github.com/Shur1ken4/owed" target="_blank" rel="noopener noreferrer" className="hover:text-text">
            GitHub
          </a>
          <a href="https://superteam.fun/earn/hackathon/long-tail" target="_blank" rel="noopener noreferrer" className="hover:text-text">
            Long Tail hackathon
          </a>
        </div>
      </div>
    </footer>
  );
}
