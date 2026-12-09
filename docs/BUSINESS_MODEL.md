# Owed — business model and pricing (research notes, Dec 9, 2026)

## How comparable markets charge

| Market | Who pays | How |
|---|---|---|
| **Xclaim** (bankruptcy claims marketplace) | Commission on trades | Takes a commission on each trade (it paid claims agent Epiq 10% of its commissions, an arrangement a court rejected). Prices are set by the market, e.g. FTX claims at ~13¢ per $1 in early 2023. Custom: the **seller** bears the risk that the claim is invalid; the **buyer** bears the recovery risk. |
| **Claim desks / institutional buyers** (Backpack's FTX program with an independent buyer, distressed-debt funds) | Hidden in the price | The buyer is the principal: it pays a discount and earns the difference when recovery pays. Backpack also ran a fee-free channel for sellers. |
| **Kalshi** | Takers more than makers | Fee = 0.07 × contracts × P × (1 − P) for takers, 0.0175 × … for makers: highest at 50¢ (most uncertain), small near 0¢ or 100¢. |
| **Polymarket** | Takers only | Makers (limit orders) pay 0%; takers pay a category-based fee (0% on some categories, up to ~1.8% on fast crypto markets). |
| **Tensor / Magic Eden** (Solana NFT markets, closest to "claim NFT" trading) | Buyer (taker) | About 2% taker fee and 0% to list. |

## What Owed does today
- **Instant bid (Owed's pool is the buyer):** bid = fair value × (1 − 40%), and never above the recovery-token market minus 10%. Owed earns the spread if recovery pays more than it paid; it loses if not. This is the claim-desk/principal model.
- **Board (peer to peer):** before Dec 9, 0% fees; now a 2% buyer fee (below).

## Owed's model (implemented Dec 9: 2% buyer fee in the atomic buy tx, checked by the server before it co-signs)
1. **Sellers pay nothing.** They are victims; "free to sell" is the right message (Backpack did the same) and matches Polymarket's 0% for makers.
2. **Buyers pay a 2% fee on board purchases**, added on top and shown before signing (the Tensor/Magic Eden norm). It goes to the Owed treasury in the **same atomic transaction**. Example: a $619.20 claim costs the buyer $631.58; the seller still gets $619.20.
3. **Instant bid keeps its spread, shown openly:** "Owed pays X; our fair-value estimate is Y; the difference is our risk premium." No extra fee.
4. **Later (B2B):** protocols pay for a "Sell now" integration on their recovery portal; funds pay for claim data and passports via API.

## Why the price makes sense for each side
- **Seller:** gets cash today, with no fee, and never less than the instant bid; can list higher and wait.
- **Buyer:** pays cents per $1 below Owed's fair-value estimate, plus 2%. The verified passport removes the "is this claim real?" risk that sellers bear in traditional claims trading.
- **Owed:** earns 2% on peer volume and the spread on pool purchases, and as the buyer of last resort it solves the cold start.

## Pricing caution (Drift specifically)
Drift victims hold DFX recovery tokens (1 DFX = $1 of loss), and DFX trades on DEX at about 1.9¢. A Drift claim is therefore worth roughly the DFX price on the market today; Owed's model estimates more (~15.7¢) because it counts pledged and frozen funds. So the demo listings ask 2.5–3.5¢ per $1: above the DFX market and above Owed's ~1.7¢ instant bid (so listing pays a seller more than selling instantly), and well below Owed's model estimate (the buyer's upside if pledges and frozen funds come through).
