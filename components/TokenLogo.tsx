/**
 * An incident's logo: the protocol token's image from CoinGecko (/coins/markets "image"), or initials when the
 * protocol has no token on CoinGecko (e.g. Slope wallet). Decorative: the name is always written next to it.
 */
export function TokenLogo({ src, name, size = 32, className = "" }: { src: string | null | undefined; name: string; size?: number; className?: string }) {
  const ok = typeof src === "string" && /^https:\/\/(coin-images|assets)\.coingecko\.com\//.test(src);
  if (ok) {
    // eslint-disable-next-line @next/next/no-img-element -- small remote CoinGecko icon; no optimisation needed
    return <img src={src} alt="" width={size} height={size} loading="lazy" referrerPolicy="no-referrer" className={`shrink-0 rounded-full bg-surface-2 ${className}`} />;
  }
  const initials = name
    .replace(/\b(protocol|wallet|drain|hack)\b/gi, "")
    .trim()
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <span aria-hidden className={`inline-flex shrink-0 items-center justify-center rounded-full border border-line bg-surface-2 font-semibold text-text-muted ${className}`} style={{ width: size, height: size, fontSize: Math.round(size * 0.38) }}>
      {initials || "?"}
    </span>
  );
}
