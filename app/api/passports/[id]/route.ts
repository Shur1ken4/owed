import type { NextRequest } from "next/server";
import { passports } from "@/lib/passport/store";
import { fail, json } from "@/lib/http/respond";

/** GET /api/passports/:id — public, so anyone can verify a claim (Day 6 /verify page). */
export async function GET(_req: NextRequest, ctx: RouteContext<"/api/passports/[id]">) {
  const { id } = await ctx.params;
  if (!/^PP-[0-9a-f]{16}$/.test(id)) return fail(404, "Passport not found.");
  const p = await passports.get(id);
  return p ? json(p) : fail(404, "Passport not found.");
}
