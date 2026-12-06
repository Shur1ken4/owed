import { owedKeyInfo } from "@/lib/passport/publicKeyInfo";
import { connection } from "next/server";
import { fail } from "@/lib/http/respond";

/** GET /.well-known/owed-pq-key.json — Owed's public Falcon-512 key for verifying Claim Passports. */
export async function GET() {
  await connection(); // read the key at request time (never bake a missing-key 503 into the build)
  try {
    return Response.json(await owedKeyInfo(), { headers: { "cache-control": "public, max-age=300", "access-control-allow-origin": "*" } });
  } catch (e) {
    console.error("[pq-key]", e instanceof Error ? e.message : e);
    return fail(503, "Signing key not configured.");
  }
}
