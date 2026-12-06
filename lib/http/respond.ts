/** JSON helpers: generic public errors, details only in server logs. */
export const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "cache-control": "no-store" } });

export const fail = (status: number, message: string) => json({ error: message }, status);

/** Read a small JSON body; refuse anything big or not JSON. */
export async function readJson(req: Request, maxBytes = 2048): Promise<unknown> {
  if (!(req.headers.get("content-type") ?? "").includes("application/json")) throw new Error("content-type");
  const declared = Number(req.headers.get("content-length") ?? "0");
  if (declared > maxBytes) throw new Error("too large");
  // Stream with a hard cap — never buffer an attacker's huge body (content-length can lie).
  const reader = req.body?.getReader();
  if (!reader) throw new Error("empty");
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new Error("too large");
    }
    chunks.push(value);
  }
  const buf = new Uint8Array(total);
  let o = 0;
  for (const c of chunks) {
    buf.set(c, o);
    o += c.byteLength;
  }
  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(buf));
}

export const CLAIM_ID = /^OWED-\d{4,}$/;
export const BASE58 = /^[1-9A-HJ-NP-Za-km-z]+$/;
