/**
 * Hack registry schema. Rule (CLAUDE.md §5): no fabricated data. Every number, address
 * and date carries at least one source URL. Anything not confirmed by an official or
 * reputable source is marked `verified: false` and shown as "Unverified" in the UI.
 */
import { z } from "zod";

const url = z.string().url();

/** A value plus where it came from. */
const sourced = <T extends z.ZodTypeAny>(value: T) =>
  z.object({
    value,
    sources: z.array(url).min(1),
    verified: z.boolean(),
    note: z.string().optional(),
  });

export const AttackerWallet = z.object({
  address: z.string().min(20),
  network: z.string(), // CoinGecko onchain network id: "solana", "eth", "arbitrum", ...
  role: z.string(), // e.g. "exploiter", "bridge recipient", "holding"
  source_url: url,
  verified: z.boolean(),
});

export const Hack = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string(),
  /** What happened, in one word family — drives copy, never the maths. */
  kind: z.enum(["protocol_exploit", "wallet_drain", "exchange_hack", "scam"]),
  /** One or two plain-English sentences for the incident card. */
  summary: z.string().min(20).max(300),
  chain: z.string(),
  date_utc: sourced(z.string().datetime()),
  total_loss_usd: sourced(z.number().positive()),
  /** What the attacker kept, when reported. Caps the stolen funds the model counts (attacker wallets can also hold the attacker's own money). */
  attacker_take_usd: sourced(z.number().positive()).nullable().default(null),
  hack_window_end_utc: sourced(z.string().datetime()).nullable(),
  /**
   * How Owed proves a wallet's loss automatically:
   * - wallet_drain: transfers from the wallet to published attacker addresses (Solana)
   * - protocol_snapshot: the protocol's own claim program / recovery-token receipts (Solana)
   * - not_supported: the Recovery Outlook works, but automatic loss proof isn't built for this chain yet
   */
  loss_mode: z.enum(["wallet_drain", "protocol_snapshot", "not_supported"]),
  /** protocol_snapshot mode: when positions were snapshotted and which oracle time priced them. */
  snapshot: z
    .object({ positions_at_utc: z.string().datetime(), oracle_prices_at_utc: z.string().datetime(), sources: z.array(url).min(1) })
    .nullable(),
  protocol_token: z
    .object({ coingecko_id: z.string(), symbol: z.string(), sources: z.array(url).min(1), role: z.string().optional() })
    .nullable(),
  recovery_token: z
    .object({
      symbol: z.string(),
      network: z.string(),
      mint: z.string(),
      claim_usd_per_token: sourced(z.number().positive()), // e.g. 1 DFX = $1 of verified loss
      /** What 1 recovery token can be redeemed for today from the protocol's recovery pool (if redeemable). */
      redemption_per_token: sourced(z.number().nonnegative()).nullable().default(null),
      mint_verified: z.boolean(),
      mint_sources: z.array(url).min(1),
      /** Program that pays recovery tokens to victims; its claim transactions prove a wallet's verified loss. */
      claim_program: z.object({ address: z.string(), claims_open_utc: z.string().datetime(), sources: z.array(url).min(1) }).nullable(),
    })
    .nullable(),
  recovery_progress: z.object({
    recovered_so_far_usd: sourced(z.number().nonnegative()).nullable(),
    pledged_not_paid_usd: sourced(z.number().nonnegative()).nullable(),
    items: z.array(
      z.object({
        kind: z.enum(["recovered", "pledged", "frozen", "other"]),
        label: z.string(),
        amount_usd: z.number().nonnegative().nullable(),
        date: z.string().optional(),
        source_url: url,
      }),
    ),
  }),
  attacker_wallets: z.array(AttackerWallet),
  /** A dated, sourced milestone worth a countdown (e.g. a bounty offer expiring). */
  deadline: z
    .object({ label: z.string(), at_utc: z.string().datetime(), sources: z.array(url).min(1), note: z.string().optional() })
    .nullable()
    .default(null),
  sources: z.array(url).min(1),
  last_reviewed: z.string(), // YYYY-MM-DD
});

export type Hack = z.infer<typeof Hack>;
export type AttackerWallet = z.infer<typeof AttackerWallet>;
