import { getHack } from "../hacks";
import { driftSnapshotLoss } from "./driftSnapshot";
import { walletDrainLoss } from "./walletDrain";
import type { LossReport } from "./types";

/** Server-side only. Amounts and prices are computed here, never accepted from a client. */
export async function computeLoss(hackId: string, wallet: string): Promise<LossReport> {
  const hack = getHack(hackId);
  if (!hack) throw new Error("unknown hack");
  if (hack.loss_mode === "protocol_snapshot") return driftSnapshotLoss(hack, wallet);
  return walletDrainLoss(hack, wallet);
}
export type { LossReport } from "./types";
