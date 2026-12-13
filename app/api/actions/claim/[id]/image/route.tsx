import { ImageResponse } from "next/og";
import { publicClaim } from "@/lib/claims/public";
import { getClaim } from "@/lib/claims/store";
import { usd, utcDate } from "@/lib/format";
import { CLAIM_ID } from "@/lib/http/respond";
import { clientIp, rateLimit } from "@/lib/http/rateLimit";

const C = { ink: "#0E0C15", surface: "#17141F", line: "#2A2537", text: "#F4F1FA", muted: "#A39DB3", mint: "#3DF2A0", coral: "#FF6B8A", violet: "#A78BFA", amber: "#FFB547" };

/** GET /api/actions/claim/:id/image — 1200×630 Blink card (DESIGN.md §6.7), rendered server-side. */
export async function GET(req: Request, ctx: RouteContext<"/api/actions/claim/[id]/image">) {
  if (!(await rateLimit(`blinkimg:ip:${clientIp(req)}`, 240, 60_000))) return new Response("Too many requests.", { status: 429 });
  const { id } = await ctx.params;
  const claim = CLAIM_ID.test(id) ? await getClaim(id) : undefined;
  if (!claim) return new Response("Not found", { status: 404 });
  const p = await publicClaim(claim);
  const status = p.status === "listed" ? null : p.status === "bought" ? "SOLD" : p.status === "sold" ? "PAID" : null;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: C.ink, padding: 48, fontFamily: "sans-serif" }}>
        <div style={{ flex: 1, display: "flex", flexDirection: "column", background: C.surface, border: `2px solid ${C.line}`, borderRadius: 32, padding: 48, position: "relative" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", color: C.muted, fontSize: 30 }}>
            <div style={{ display: "flex", color: C.text, fontSize: 40, fontWeight: 700 }}>owed</div>
            <div style={{ display: "flex" }}>{`${p.id}${p.demo ? " · demo" : ""} · devnet`}</div>
          </div>
          <div style={{ display: "flex", marginTop: 36, color: C.text, fontSize: 56, fontWeight: 700 }}>{`Owed claim · ${p.hackName} hack`}</div>
          <div style={{ display: "flex", color: C.muted, fontSize: 28, marginTop: 8 }}>{`${utcDate(p.hackDate)} · ${p.chain}`}</div>
          <div style={{ display: "flex", marginTop: 44, gap: 64 }}>
            <div style={{ display: "flex", flexDirection: "column" }}>
              <div style={{ display: "flex", color: C.muted, fontSize: 26 }}>Verified loss</div>
              <div style={{ display: "flex", color: C.coral, fontSize: 72, fontWeight: 700 }}>{usd(p.claimUsd)}</div>
            </div>
            <div style={{ display: "flex", flexDirection: "column" }}>
              <div style={{ display: "flex", color: C.muted, fontSize: 26 }}>{p.askUsd !== null ? "Ask (test USDC)" : p.status === "sold" ? "Owed paid" : "Owed's offer"}</div>
              <div style={{ display: "flex", color: C.mint, fontSize: 72, fontWeight: 700 }}>{usd(p.askUsd ?? p.owedBidUsd)}</div>
            </div>
          </div>
          <div style={{ display: "flex", marginTop: "auto", justifyContent: "space-between", alignItems: "center" }}>
            {p.pqSigned ? (
              <div style={{ display: "flex", color: C.violet, border: `2px solid ${C.violet}`, borderRadius: 999, padding: "6px 20px", fontSize: 26 }}>Post-quantum signed passport</div>
            ) : (
              <div style={{ display: "flex" }} />
            )}
            <div style={{ display: "flex", color: C.muted, fontSize: 24 }}>Data provided by CoinGecko</div>
          </div>
          {status && (
            <div style={{ display: "flex", position: "absolute", right: 70, top: 250, transform: "rotate(-12deg)", border: `6px solid ${C.mint}`, color: C.mint, fontSize: 80, fontWeight: 800, padding: "4px 28px", borderRadius: 16 }}>
              {status}
            </div>
          )}
        </div>
      </div>
    ),
    { width: 1200, height: 630, headers: { "Access-Control-Allow-Origin": "*", "Cache-Control": "public, max-age=60" } },
  );
}
