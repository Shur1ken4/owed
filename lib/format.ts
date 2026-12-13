/** Number formatting per DESIGN.md §7: $12,400 (no decimals ≥ $1,000), $0.0165 token prices, 1-dp percentages. */
const MINUS = "−";

export function usd(v: number | null | undefined, opts: { compact?: boolean } = {}): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return "Unavailable";
  const a = Math.abs(v);
  const sign = v < 0 ? MINUS : "";
  if (opts.compact && a >= 1e6) return `${sign}$${(a / 1e6).toLocaleString("en-US", { maximumFractionDigits: a >= 1e8 ? 0 : 1 })}M`;
  if (a >= 1000) return `${sign}$${Math.round(a).toLocaleString("en-US")}`;
  if (a >= 1) return `${sign}$${a.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  if (a === 0) return "$0";
  return `${sign}$${a.toLocaleString("en-US", { maximumSignificantDigits: 3 })}`;
}

/** Token prices: keep precision ($0.99985, $0.0174, $142.37) - never round a $0.9998 stablecoin to "$1". */
export function tokenPrice(v: number | null | undefined): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return "Unavailable";
  if (v >= 1000) return usd(v);
  return `$${v.toLocaleString("en-US", { maximumSignificantDigits: 5 })}`;
}

export function pct(v: number | null | undefined, signed = true): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return "Unavailable";
  const s = Math.abs(v).toFixed(1) + "%";
  return signed ? (v > 0 ? "+" : v < 0 ? MINUS : "") + s : s;
}

export function shortAddr(a: string): string {
  return a.length > 12 ? `${a.slice(0, 4)}…${a.slice(-4)}` : a;
}

export function utcDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

export function utcTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" }) + " UTC";
}

export function ago(iso: string | null, now = Date.now()): string {
  if (!iso) return "Unknown";
  const d = Math.max(0, now - Date.parse(iso));
  const day = 86_400_000;
  if (d < 3_600_000) return `${Math.max(1, Math.round(d / 60_000))} min ago`;
  if (d < day) return `${Math.round(d / 3_600_000)} h ago`;
  if (d < 60 * day) {
    const n = Math.round(d / day);
    return `${n} ${n === 1 ? "day" : "days"} ago`;
  }
  return `${Math.round(d / (30 * day))} months ago`;
}

/** Mainnet explorer links for incident data (Owed's own devnet transactions use TxLink). */
export function explorerAddress(network: string, address: string): string | null {
  if (network === "solana") return `https://solscan.io/account/${address}`;
  if (network === "eth") return `https://etherscan.io/address/${address}`;
  if (network === "sui") return `https://suiscan.xyz/mainnet/account/${address}`;
  return null;
}

/** Cents per $1 of claim, the same on every screen: two decimals under 10¢ (1.48¢ vs 1.54¢ is the trade), whole cents above. */
export function cents(rate: number): string {
  return `${(rate * 100).toFixed(rate < 0.1 ? 2 : 0)}¢`;
}
