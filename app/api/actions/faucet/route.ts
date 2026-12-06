import type { NextRequest } from "next/server";
import { z } from "zod";
import { jsonFileStore } from "@/lib/storage/jsonFile";
import { dripTestFunds, FAUCET } from "@/lib/solana/market";
import { explorerTx } from "@/lib/solana/config";
import { actionError, actionJson, actionOptions } from "@/lib/http/actions";
import { clientIp, rateLimit } from "@/lib/http/rateLimit";
import { BASE58, readJson } from "@/lib/http/respond";

export const OPTIONS = actionOptions;

/** Per wallet per UTC day + a global daily cap (test USDC is worthless; devnet SOL is not unlimited). */
const drips = jsonFileStore<number>("faucet", (v) => z.number().int().nonnegative().parse(v));
const DAILY_CAP = 150;

const Body = z.object({ account: z.string().min(32).max(44).regex(BASE58) }).passthrough();

/** POST /api/actions/faucet { account } — devnet only: 1,000 test USDC (+ a little devnet SOL if low) so anyone can try buying. */
export async function POST(req: NextRequest) {
  if (!(await rateLimit(`faucet:ip:${clientIp(req)}`, 10, 3_600_000))) return actionError(429, "Faucet limit reached for now. Try again in an hour.");
  let account: string;
  try {
    account = Body.parse(await readJson(req, 4096)).account;
  } catch {
    return actionError(400, "Send { account } as JSON.");
  }
  const day = new Date().toISOString().slice(0, 10);
  const t = Date.now();
  const first = (await drips.putIfAbsent(`${account}:${day}`, t)) === t; // false = this wallet already dripped today
  if (!first) return actionError(429, "This wallet already got test USDC today. Try tomorrow.");
  if (!(await claimSlot(day))) {
    await drips.remove(`${account}:${day}`);
    return actionError(429, "Today's faucet is empty. Try tomorrow.");
  }
  try {
    const r = await dripTestFunds(account);
    return actionJson({
      type: "post",
      message: `Sent ${FAUCET.usdc.toLocaleString("en-US")} test USDC${r.sol ? ` and ${r.sol} devnet SOL` : ""} (devnet, worthless). ${explorerTx(r.signature)}`,
    });
  } catch (e) {
    await drips.remove(`${account}:${day}`); // failed drip doesn't use up the wallet's daily turn
    console.error("[faucet]", e instanceof Error ? e.message : e);
    return actionError(500, "The faucet couldn't send right now. Please try again later.");
  }
}

async function claimSlot(day: string): Promise<boolean> {
  const key = `count:${day}`;
  await drips.putIfAbsent(key, 0);
  let ok = false;
  await drips.update(key, (n) => {
    ok = n < DAILY_CAP;
    return ok ? n + 1 : n;
  });
  return ok;
}
