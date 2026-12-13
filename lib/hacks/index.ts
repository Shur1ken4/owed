import cetus from "./data/cetus.json";
import drift from "./data/drift.json";
import hylo from "./data/hylo.json";
import slope from "./data/slope.json";
import { Hack } from "./schema";

/** All seeded hacks, validated at load time — a bad registry file fails loudly, never silently. */
export const HACKS: Hack[] = [drift, hylo, slope, cetus].map((h) => Hack.parse(h));

export function getHack(id: string): Hack | undefined {
  return HACKS.find((h) => h.id === id);
}

export { Hack } from "./schema";

/** True when Owed can prove a wallet's loss for this incident automatically (and so mint a claim). */
export const claimsSupported = (h: Hack) => h.loss_mode !== "not_supported";
