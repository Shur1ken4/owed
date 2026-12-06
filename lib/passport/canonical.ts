/**
 * Canonical JSON for Claim Passports. Runs identically on the server and in the browser
 * (/verify recomputes the hash client-side), so it has no Node-only imports.
 * Rules: keys sorted (code-point order) at every level · strings NFC-normalised · NO numbers
 * (every amount/price is a decimal string, so formatting can never drift) · no undefined.
 */
export type Canon = string | boolean | null | Canon[] | { [k: string]: Canon };

export function canonicalize(v: unknown): string {
  return JSON.stringify(normalize(v));
}

function normalize(v: unknown, path = "$"): Canon {
  if (v === null || typeof v === "boolean") return v;
  if (typeof v === "string") return v.normalize("NFC");
  if (typeof v === "number") throw new Error(`${path}: numbers are not allowed in a passport — use a decimal string`);
  if (Array.isArray(v)) return v.map((x, i) => normalize(x, `${path}[${i}]`));
  if (typeof v === "object") {
    const out: { [k: string]: Canon } = {};
    for (const k of Object.keys(v as object).sort()) {
      const x = (v as Record<string, unknown>)[k];
      if (x === undefined) throw new Error(`${path}.${k}: undefined is not allowed`);
      out[k] = normalize(x, `${path}.${k}`);
    }
    return out;
  }
  throw new Error(`${path}: unsupported type ${typeof v}`);
}

/** SHA-256 (hex) via WebCrypto — same result in Node 20+ and every modern browser. */
export async function sha256Hex(text: string): Promise<string> {
  const d = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function passportHash(body: unknown): Promise<string> {
  return sha256Hex(canonicalize(body));
}
