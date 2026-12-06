/** Solana Actions (Blinks) helpers — spec v2 (github.com/solana-developers/solana-actions, packages/actions-spec). */
import { DEVNET_GENESIS_HASH } from "../solana/devnetGuard";

export const ACTION_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,PUT,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, Content-Encoding, Accept-Encoding, X-Accept-Action-Version, X-Accept-Blockchain-Ids",
  "Access-Control-Expose-Headers": "X-Action-Version, X-Blockchain-Ids",
  "X-Action-Version": "2.4",
  "X-Blockchain-Ids": `solana:${DEVNET_GENESIS_HASH.slice(0, 32)}`, // CAIP-2 devnet id
  "Cache-Control": "no-store",
};

export const actionJson = (data: unknown, status = 200) => Response.json(data, { status, headers: ACTION_HEADERS });
/** Spec ActionError: { message } — shown to the user by the Blink client. */
export const actionError = (status: number, message: string) => actionJson({ message }, status);
export const actionOptions = () => new Response(null, { status: 204, headers: ACTION_HEADERS });

/** Public base URL: NEXT_PUBLIC_APP_URL, else Vercel's production domain, else the request's origin, else localhost. */
export function appUrl(req?: Request): string {
  const env = process.env.NEXT_PUBLIC_APP_URL;
  if (env) return env.replace(/\/$/, "");
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  return req ? new URL(req.url).origin : "http://localhost:3000";
}

/** dial.to link that renders the Blink for a claim (devnet). */
export function blinkUrl(base: string, claimId: string): string {
  return `https://dial.to/?action=${encodeURIComponent(`solana-action:${base}/api/actions/claim/${claimId}`)}&cluster=devnet`;
}
