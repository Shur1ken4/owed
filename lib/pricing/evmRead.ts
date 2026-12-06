/**
 * Minimal READ-ONLY Ethereum JSON-RPC (one method: eth_getBalance). Used ONLY as a fallback when the
 * CoinGecko wallet endpoint (Analyst plan) isn't available: it gives the native ETH balance of a
 * published attacker wallet, which CoinGecko then prices. No keys, no writes.
 */
const EVM_ADDRESS = /^0x[0-9a-fA-F]{40}$/;

export function ethRpcUrl(): string {
  return process.env.ETH_RPC_URL || "https://ethereum-rpc.publicnode.com";
}

/** Native ETH balance in wei. */
export async function ethBalanceWei(address: string): Promise<bigint> {
  if (!EVM_ADDRESS.test(address)) throw new Error("evmRead: invalid address");
  const res = await fetch(ethRpcUrl(), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_getBalance", params: [address, "latest"] }),
    signal: AbortSignal.timeout(15_000),
  });
  const body = (await res.json()) as { result?: string; error?: { message: string } };
  if (body.error || typeof body.result !== "string" || !/^0x[0-9a-f]+$/i.test(body.result)) throw new Error(`eth_getBalance failed: ${body.error?.message ?? "bad response"}`);
  return BigInt(body.result);
}
