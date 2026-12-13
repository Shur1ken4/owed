import { ImageResponse } from "next/og";
import { claimsSupported, getHack, HACKS } from "@/lib/hacks";
import { usd, utcDate } from "@/lib/format";

/** Share card for an incident page (X, Telegram, Discord). Registry facts only: no live numbers baked into an image. */
export const alt = "Owed: hack claims, priced and traded on Solana";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export function generateStaticParams() {
  return HACKS.map((h) => ({ id: h.id }));
}

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const h = getHack((await params).id);
  const name = h?.name ?? "Owed";
  const cta = !h ? "Hack claims, priced and traded" : claimsSupported(h) ? "Victims: check what your claim is worth today" : "Victims: register your loss, first in line for an offer";
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, background: "#16151A", color: "#F6F3EC" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16, fontSize: 30 }}>
          <div style={{ display: "flex", padding: "6px 16px", borderRadius: 999, border: "2px solid #FF6B8A", color: "#FF6B8A", fontSize: 24 }}>{h ? `${h.chain} · ${utcDate(h.date_utc.value)}` : "Solana"}</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: 92, fontWeight: 700, lineHeight: 1.05 }}>{h ? `The ${name} hack` : name}</div>
          {h && <div style={{ display: "flex", marginTop: 18, fontSize: 56, color: "#FF6B8A" }}>{`${usd(h.total_loss_usd.value)} lost`}</div>}
          <div style={{ display: "flex", marginTop: 28, fontSize: 36, color: "#3DF2A0" }}>{`${cta} →`}</div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", fontSize: 26, color: "#B9B4C7" }}>
          <div style={{ display: "flex", fontSize: 44, fontWeight: 700, color: "#F6F3EC" }}>owed</div>
          <div style={{ display: "flex" }}>Stolen funds tracked live with CoinGecko data · Solana</div>
        </div>
      </div>
    ),
    size,
  );
}
