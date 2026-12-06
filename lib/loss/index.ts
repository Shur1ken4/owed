import { getHack } from "../hacks";
import { driftSnapshotLoss } from "./driftSnapshot";
import { walletDrainLoss } from "./walletDrain";
import type { LossReport } from "./types";

export class LossNotSupportedError extends Error {
  constructor(id: string) {
    super(`automatic loss proof not supported for ${id}`);
  }
}

/** Server-side only. Amounts and prices are computed here, never accepted from a client. */
export async function computeLoss(hackId: string, wallet: string): Promise<LossReport> {
  const hack = getHack(hackId);
  if (!hack) throw new Error("unknown hack");
  if (hack.loss_mode === "protocol_snapshot") return driftSnapshotLoss(hack, wallet);
  if (hack.loss_mode === "wallet_drain") return walletDrainLoss(hack, wallet);
  throw new LossNotSupportedError(hack.id);
}
export type { LossReport } from "./types";
