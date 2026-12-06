import type { NextRequest } from "next/server";
import { getOutlook } from "@/lib/pricing/outlook";
import { clientIp, rateLimit } from "@/lib/http/rateLimit";
import { fail, json } from "@/lib/http/respond";

/** GET /api/hacks/[id]/outlook — the Recovery Outlook (public; same for everyone, memoised 60 s). */
export async function GET(req: NextRequest, ctx: RouteContext<"/api/hacks/[id]/outlook">) {
  if (!(await rateLimit(`outlook:ip:${clientIp(req)}`, 30, 60_000))) return fail(429, "Too many requests. Try again in a minute.");
  const { id } = await ctx.params;
  if (!/^[a-z0-9-]{1,40}$/.test(id)) return fail(404, "Unknown incident.");
  const p = getOutlook(id);
  if (!p) return fail(404, "Unknown incident.");
  try {
    return json(await p);
  } catch (e) {
    console.error("[outlook]", e instanceof Error ? e.message : e);
    return fail(502, "Couldn't load market data right now. Please try again.");
  }
}
