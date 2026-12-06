import Link from "next/link";
import { StatusPill } from "./ui";
import { WalletButton } from "./WalletButton";

export function TicketIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} className={className} aria-hidden>
      <path d="M3 7a2 2 0 012-2h14a2 2 0 012 2v2a2 2 0 000 4v2a2 2 0 01-2 2H5a2 2 0 01-2-2v-2a2 2 0 000-4V7z" />
      <path d="M14 5v12" strokeDasharray="2 2" />
    </svg>
  );
}

const nav = [
  // Claims board (Day 7) is added when it exists — no dead links.
  { href: "/#incidents", label: "Incidents" },
  { href: "/#how", label: "How it works" },
  { href: "/#trust", label: "Why trust the numbers" },
  { href: "/verify", label: "Verify a passport" },
];

export function TopBar() {
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-ink/90 backdrop-blur">
      <div className="mx-auto flex h-16 w-full max-w-[1200px] items-center gap-6 px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2 font-display text-xl font-bold lowercase text-text focus-visible:outline-2 focus-visible:outline-violet" aria-label="Owed home">
          <TicketIcon className="h-5 w-5 text-mint" />
          owed
        </Link>
        <nav aria-label="Main" className="hidden gap-6 text-sm text-text-muted md:flex">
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
    </header>
  );
}

export function Footer() {
  return (
    <footer className="mt-24 border-t border-line">
      <div className="mx-auto grid w-full max-w-[1200px] gap-4 px-4 py-10 text-sm text-text-muted sm:px-6 md:grid-cols-[1fr_auto]">
        <div className="space-y-2">
          <p className="text-text">Devnet demo — test USDC only. Not financial advice. Not a legal transfer of claims.</p>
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
