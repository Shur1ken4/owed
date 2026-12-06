/**
 * Devnet guard: every write action (minting, sending USDC, memos, sales) must call
 * assertDevnet() first. It refuses to run unless both the RPC URL and the cluster
 * setting clearly point at Solana devnet (or a local validator).
 */

const MAINNET_HINTS = ["mainnet", "api.mainnet-beta.solana.com"];
const DEVNET_HINTS = ["devnet", "localhost", "127.0.0.1"];

export class NotDevnetError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NotDevnetError";
  }
}

export function isDevnetRpc(rpcUrl: string | undefined): boolean {
  if (!rpcUrl) return false;
  const url = rpcUrl.toLowerCase();
  if (MAINNET_HINTS.some((h) => url.includes(h))) return false;
  return DEVNET_HINTS.some((h) => url.includes(h));
}

export function assertDevnet(
  rpcUrl: string | undefined = process.env.SOLANA_RPC_URL,
  cluster: string | undefined = process.env.NEXT_PUBLIC_SOLANA_CLUSTER,
): void {
  if (cluster !== "devnet") {
    throw new NotDevnetError(
      `Refusing write action: NEXT_PUBLIC_SOLANA_CLUSTER is "${cluster ?? "unset"}", expected "devnet".`,
    );
  }
  if (!isDevnetRpc(rpcUrl)) {
    throw new NotDevnetError(
      `Refusing write action: SOLANA_RPC_URL does not look like a devnet RPC (${rpcUrl ?? "unset"}).`,
    );
  }
}

/** Devnet's genesis hash — the chain's permanent fingerprint (mainnet: 5eykt4Us…N9d). */
export const DEVNET_GENESIS_HASH = "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG";
export const MAINNET_GENESIS_HASH = "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d";

const LOCAL = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/;

/**
 * Stronger check than the URL text: ask the RPC which chain it is. A URL can say "devnet"
 * and still point at mainnet; the genesis hash can't lie. Local validators are allowed
 * (their genesis is random) but only on localhost.
 */
export function assertDevnetGenesis(genesisHash: string, rpcUrl: string): void {
  if (genesisHash === DEVNET_GENESIS_HASH) return;
  if (genesisHash !== MAINNET_GENESIS_HASH && LOCAL.test(rpcUrl)) return;
  throw new NotDevnetError(`Refusing write action: RPC ${rpcUrl} is not Solana devnet (genesis ${genesisHash}).`);
}
