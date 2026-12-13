import type { NextRequest } from "next/server";
import { passports } from "@/lib/passport/store";
import { fail, json } from "@/lib/http/respond";
import { clientIp, rateLimit } from "@/lib/http/rateLimit";

/** GET /api/passports/:id — public, so anyone can verify a claim (Day 6 /verify page). */
export async function GET(req: NextRequest, ctx: RouteContext<"/api/passports/[id]">) {
  if (!(await rateLimit(`passport:ip:${clientIp(req)}`, 120, 60_000))) return fail(429, "Too many requests. Try again in a minute.");
  const { id } = await ctx.params;
  if (!/^PP-[0-9a-f]{16}$/.test(id)) return fail(404, "Passport not found.");
  const p = await passports.get(id);
  return p ? json(p) : fail(404, "Passport not found.");
}
