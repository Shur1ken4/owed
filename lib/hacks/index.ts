import drift from "./data/drift.json";
import { Hack } from "./schema";

/** All seeded hacks, validated at load time — a bad registry file fails loudly, never silently. */
export const HACKS: Hack[] = [drift].map((h) => Hack.parse(h));

export function getHack(id: string): Hack | undefined {
  return HACKS.find((h) => h.id === id);
}

export { Hack } from "./schema";
