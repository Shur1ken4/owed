/**
 * Exact decimal arithmetic on strings via BigInt — money never goes through floating point.
 * (CoinGecko prices arrive as JS numbers; we convert them with toDecimalString first.)
 */
const RE = /^-?\d+(\.\d+)?$/;

export function toDecimalString(n: number | string): string {
  if (typeof n === "string") {
    if (!RE.test(n)) throw new Error(`not a decimal: ${n}`);
    return n;
  }
  if (!Number.isFinite(n)) throw new Error(`not finite: ${n}`);
  // toPrecision(15) keeps every significant digit a double reliably holds, then strip exponent.
  const s = Number(n.toPrecision(15)).toLocaleString("en-US", { useGrouping: false, maximumFractionDigits: 20 });
  if (!RE.test(s)) throw new Error(`bad number ${n}`);
  return s;
}

function parse(s: string): { v: bigint; scale: number } {
  if (!RE.test(s)) throw new Error(`not a decimal: ${s}`);
  const neg = s.startsWith("-");
  const [i, f = ""] = (neg ? s.slice(1) : s).split(".");
  const v = BigInt(i + f) * (neg ? -1n : 1n);
  return { v, scale: f.length };
}

function fmt(v: bigint, scale: number): string {
  const neg = v < 0n;
  let s = (neg ? -v : v).toString().padStart(scale + 1, "0");
  if (scale > 0) s = s.slice(0, -scale) + "." + s.slice(-scale);
  return (neg ? "-" : "") + s;
}

/** Round half-up (away from zero) to `dp` decimal places. */
export function round(s: string, dp: number): string {
  const { v, scale } = parse(s);
  if (scale <= dp) return fmt(v * 10n ** BigInt(dp - scale), dp);
  const div = 10n ** BigInt(scale - dp);
  const q = v / div;
  const r = v % div;
  const up = (r < 0n ? -r : r) * 2n >= div;
  return fmt(up ? q + (v < 0n ? -1n : 1n) : q, dp);
}

export function mul(a: string, b: string): string {
  const x = parse(a);
  const y = parse(b);
  return fmt(x.v * y.v, x.scale + y.scale);
}

export function add(a: string, b: string): string {
  const x = parse(a);
  const y = parse(b);
  const s = Math.max(x.scale, y.scale);
  return fmt(x.v * 10n ** BigInt(s - x.scale) + y.v * 10n ** BigInt(s - y.scale), s);
}

/** Raw integer token amount + decimals → exact decimal string. */
export function fromRaw(raw: string | bigint, decimals: number): string {
  return fmt(BigInt(raw), decimals);
}
