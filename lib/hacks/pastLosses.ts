/**
 * Famous past crypto losses for the landing page "wall". Display only: these are NOT incidents Owed
 * supports for claims (those live in lib/hacks/data with full sourcing).
 * Figures and dates: rekt.news leaderboard, read Dec 7 2026. Drift and Cetus use our own sourced registry.
 * "returned": the attacker handed back most of the funds, widely reported (shows claims can recover).
 */
export const PAST_LOSSES_SOURCE = "https://rekt.news/leaderboard/";

export interface PastLoss {
  name: string;
  usd: number;
  date: string; // YYYY-MM
  hackId?: string; // links to our Recovery Outlook when we cover it
  returned?: boolean;
}

export const PAST_LOSSES: PastLoss[] = [
  { name: "Bybit", usd: 1_436_173_027, date: "2025-02" },
  { name: "Ronin Network", usd: 624_000_000, date: "2022-03" },
  { name: "Poly Network", usd: 611_000_000, date: "2021-08", returned: true },
  { name: "Wormhole", usd: 326_000_000, date: "2022-02" },
  { name: "Drift Protocol", usd: 0, date: "2026-04", hackId: "drift" }, // value filled from the registry
  { name: "Cetus", usd: 0, date: "2025-05", hackId: "cetus" }, // value filled from the registry
  { name: "Euler Finance", usd: 197_000_000, date: "2023-03", returned: true },
  { name: "Mango Markets", usd: 115_000_000, date: "2022-10" },
];
