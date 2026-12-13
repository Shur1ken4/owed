/** The exact text a wallet signs to prove ownership (browser-safe; verified in walletProof.ts). */
export type ProofAction = "sell" | "list" | "delist" | "create-claim" | "register";

export function proofMessage(action: ProofAction, claimId: string, wallet: string, timeMs: number): string {
  return `Owed: ${action} ${claimId}\nWallet: ${wallet}\nTime: ${timeMs}\nDevnet only.`;
}
