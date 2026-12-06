/** JSON helpers: generic public errors, details only in server logs. */
export const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "cache-control": "no-store" } });

export const fail = (status: number, message: string) => json({ error: message }, status);

/** Read a small JSON body; refuse anything big or not JSON. */
export async function readJson(req: Request, maxBytes = 2048): Promise<unknown> {
  if (!(req.headers.get("content-type") ?? "").includes("application/json")) throw new Error("content-type");
  const text = await req.text();
  if (text.length > maxBytes) throw new Error("too large");
  return JSON.parse(text);
}

export const CLAIM_ID = /^OWED-\d{4,}$/;
export const BASE58 = /^[1-9A-HJ-NP-Za-km-z]+$/;
