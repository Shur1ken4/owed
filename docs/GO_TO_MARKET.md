# Owed — two-sided marketplace: who, how they find us, how they onboard

Owed connects two people who want opposite things:

| | **Seller: the hack victim** | **Buyer: the recovery investor** |
|---|---|---|
| Wants | Cash **now** for money that may come back in years | A verified claim **below** what it will likely pay |
| Fears | Being scammed again; selling too cheap; paperwork | Fake or inflated claims; illiquidity; total loss |
| Owed answers | Loss priced by CoinGecko at the hack minute; instant bid from the pool; one atomic tx (USDC arrives or nothing happens) | Claim Passport (sourced prices, post-quantum signed, anchored on Solana); fair-value estimate with every input shown; price in **cents per $1** |
| Entry point | Landing → "Sell my claim" → `/claim/new` (4-step stepper) | Landing → "Browse claims" / header "Buy claims" → `/board` ("How buying works" strip) |

## What we learned from similar markets (Dec 9 research)

- **Bankruptcy claim desks (Xclaim, Figure Markets FTX claims, Backpack FTX claims).** Sellers verify the claim and identity, then get matched to a buyer or an institutional bid. Prices are quoted as **cents on the dollar** (FTX claims traded at about 13–15¢ in early 2023 and above 50¢ later). Clean, well-documented claims get better prices. Owed copies three things: the "cents per $1" language, "verified claim first", and an **always-on institutional bid** (Backpack partnered with an independent buyer; Owed's pool plays that role, so a seller never waits for a match).
- **Both sides do KYC in real claim transfers** (FTX DM's PwC transfer guide). Owed is a devnet demo with no KYC; a production version needs KYC on both sides plus a legal assignment of the claim. That is stated on screen ("not yet a legal transfer").
- **Polymarket / Kalshi.** The market itself is the homepage, the price is one big number (a probability or cents), signup takes seconds with wallet or social login, and "How it works" is always in the header. Owed now does the same: the price is a big "¢ per $1" number on every listing, and "How it works" sits in the nav.

## How we reach each side

**Sellers (victims).** They gather in the same places right after every hack:
1. **The hack's own recovery channels**: protocol Discord/Telegram recovery threads, post-mortem X threads, and the recovery-portal FAQ. Reply with a **"Check my claim" Blink** that opens the flow pre-filled with that incident.
2. **Protocols as partners**: a recovery portal (Drift's DFX page, for example) links "Sell now instead of waiting". The protocol wants its victims to have an option; Owed brings the liquidity.
3. **Incident pages that rank**: `/hack/[id]` is a sourced recovery tracker (stolen funds valued live, recovery %, recovery-token market). Victims search for exactly this.
4. **Communities**: Superteam chapters, rekt.news readers, wallet-drain support groups.

**Buyers (investors).**
1. **Distressed-debt and crypto funds** that already bought FTX/Celsius claims. They need verified, priced deal flow; the Claim Passport is the due-diligence pack.
2. **Retail "recovery traders"**: the Polymarket crowd. A claim is a bet on recovery with a visible price; share listings as **"Buy this claim" Blinks** on X.
3. **The protocol itself or its backers**: buying back claims below par can be cheaper than repaying in full.

## Cold start: why the market works on day one
Two-sided markets die when one side is empty. Owed's **instant bid from its own pool** is always the buyer of last resort. Sellers always get a price, and peer buyers on the board compete to beat it. Liquidity grows from there.

## Honest status
Devnet demo: test USDC, no KYC, and the claim token is not a legal transfer of the underlying claim. Prices and fair values come from live CoinGecko/GeckoTerminal data; recovery probabilities are visible assumptions, not facts.

Sources: [Fortune on Xclaim](https://fortune.com/crypto/2023/04/11/bankruptcy-marketplace-xclaim-raises-7-million-after-crypto-rebrand/) ·
[The Block on FTX claim prices](https://www.theblock.co/news/business/2023-01-14-ftxs-5-billion-haul-fails-to-boost-price-of-bankruptcy-claims-xclaim-says-202029) ·
[PwC FTX DM claim transfers guide](https://www.pwc.com/bs/en/services/business-restructuring-ftx-digital-markets/assets/claim-transfers-user-guide-november-2025.pdf) ·
[Backpack: sell your FTX claim](https://support.backpack.exchange/exchange/exchange-account/sell-your-ftx-international-claim-via-backpack-exchange) ·
[Cointelegraph on FTX claim auctions](https://cointelegraph.com/news/ftx-bankruptcy-creditor-claims-sold-over-50c-auction) ·
[CoinGecko Learn: crypto bankruptcy claims](https://www.coingecko.com/learn/crypto-bankruptcy-claims)
