/**
 * Public victim wallets used for the labelled DEMO path (a judge has no hacked wallet of their own).
 * Each loss is real and re-verified by the server from chain + CoinGecko data on every demo — nothing here
 * is an amount. Safe to import in the browser (addresses only).
 */
export interface DemoVictim {
  hackId: string;
  wallet: string;
  label: string;
  evidence: string; // the public transaction that proves the loss
}

export const DEMO_VICTIMS: DemoVictim[] = [
  {
    hackId: "drift",
    wallet: "6Kbv9MESKtKPwmGZZ98jEzxTpfdiZaTmJJDKPgFi4kGu",
    label: "Mid-size Drift claim (still holds all its DFX)",
    evidence: "https://solscan.io/account/6Kbv9MESKtKPwmGZZ98jEzxTpfdiZaTmJJDKPgFi4kGu",
  },
  {
    hackId: "drift",
    wallet: "8k6eCbek7raLBjBCtNNtqyPDkurSS6XJPBY3r77fXMPz",
    label: "Large Drift claim (thin DEX pools make selling it there costly)",
    evidence: "https://solscan.io/account/8k6eCbek7raLBjBCtNNtqyPDkurSS6XJPBY3r77fXMPz",
  },
  {
    hackId: "slope-wallet",
    wallet: "3C5ovSc6aq1HnpP7q2cr8SoagnaAs49pFEvDL4bUzB8C",
    label: "Slope drain victim (2022 prices need CoinGecko's paid plan)",
    evidence: "https://solscan.io/tx/23otmUjmaZB9oGNPfGiVz6dZwshDVDvErkNo3TtiUDYE1N2dijNcnkec18Er6k1615oQe2iLLtj8zYek7Ep358tQ",
  },
];

export const demoVictimsFor = (hackId: string) => DEMO_VICTIMS.filter((d) => d.hackId === hackId);
export const isDemoVictim = (hackId: string, wallet: string) => DEMO_VICTIMS.some((d) => d.hackId === hackId && d.wallet === wallet);
