/**
 * "Register your loss" for incidents where Owed can't prove losses automatically yet (loss_mode "not_supported",
 * e.g. the protocol hasn't published a snapshot or claim token). A wallet-signed, self-reported entry: it is NOT a
 * verified claim, never priced, never minted. Owed reviews it and contacts the victim when offers open.
 * Server-only. Contacts are private: only counts and the reported total are ever returned publicly.
 */
import { getDoc, setDoc, withLock } from "../storage/kv";

const DOC = "interest";

export interface Registration {
  lossUsd: number | null; // self-reported, unverified
  contact: string | null; // X / Telegram handle, private
  at: string;
  updatedAt: string;
}
type All = Record<string, Record<string, Registration>>; // hackId → wallet → entry

export interface InterestSummary {
  hackId: string;
  wallets: number;
  reportedUsd: number; // sum of self-reported losses (unverified)
}

export function registerLoss(
  hackId: string,
  wallet: string,
  input: { lossUsd: number | null; contact: string | null },
  now = new Date(),
): Promise<{ updated: boolean; summary: InterestSummary }> {
  return withLock(DOC, async () => {
    const all = (await getDoc<All>(DOC)) ?? {};
    const forHack = (all[hackId] ??= {});
    const prev = forHack[wallet];
    const at = now.toISOString();
    forHack[wallet] = { lossUsd: input.lossUsd, contact: input.contact, at: prev?.at ?? at, updatedAt: at };
    await setDoc(DOC, all);
    return { updated: Boolean(prev), summary: summarise(hackId, forHack) };
  });
}

export async function interestSummary(hackId: string): Promise<InterestSummary> {
  const all = (await getDoc<All>(DOC)) ?? {};
  return summarise(hackId, all[hackId] ?? {});
}

function summarise(hackId: string, forHack: Record<string, Registration>): InterestSummary {
  const entries = Object.values(forHack);
  return { hackId, wallets: entries.length, reportedUsd: entries.reduce((s, e) => s + (e.lossUsd ?? 0), 0) };
}
