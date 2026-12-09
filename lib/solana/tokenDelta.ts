/** Pure: how much a token account's balance changed in a confirmed transaction (base units; missing = 0). */
interface Bal { accountIndex: number; amount: { basisPoints: bigint } }
export function tokenDelta(accounts: readonly string[], pre: readonly Bal[], post: readonly Bal[], tokenAccount: string): bigint {
  const i = accounts.indexOf(tokenAccount);
  if (i < 0) return 0n;
  const at = (list: readonly Bal[]) => list.find((b) => b.accountIndex === i)?.amount.basisPoints ?? 0n;
  return at(post) - at(pre);
}
