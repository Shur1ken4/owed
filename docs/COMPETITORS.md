# Competitors, precedents and what Owed takes from them (researched Dec 6, 2026)

## The market today
| Who | What | Price / UX facts | Lesson for Owed |
|---|---|---|---|
| **Drift DFX** (Solana, Oct 2026) | 1 DFX per $1 verified loss; burn for pro-rata share of recovery pool | Redeem ≈ $0.0104 at launch (pool ≈ $3.1M); DEX ≈ $0.0168; redeeming forfeits future payouts ([The Block](https://www.theblock.co/news/ecosystems/2026-10-02-drift-opens-exploit-recovery-claims-initial-payouts-just-over-1-user-losses-417581)) | Show **redeem vs DEX vs Owed vs hold** side by side; say clearly that selling forfeits future recoveries |
| AR.ca critique of DFX | Probability-weighted NPV ≈ $0.15/token vs $0.01 redemption ([AR.ca](https://www.ar.ca/blog/drifts-recovery-token-is-a-distressed-amortization-debt-vehicle)) | Nobody shows a transparent, sourced fair value → **Owed's Recovery Outlook does exactly this**, with editable assumptions |
| **Xclaim** | FTX/Celsius/Voyager claims marketplace, verified buyers/sellers | "Pristine" (fully documented) FTX claims ≈ 15.5¢, others 2–3 pts lower ([The Block](https://www.theblock.co/amp/post/202029/ftxs-5-billion-haul-fails-to-boost-price-of-bankruptcy-claims-xclaim-says)) | **Evidence quality tier** on the Claim Passport, with a visible price effect |
| **Figure Markets** (FTX claims) | Order book, KYC, not tokenized ([BusinessWire](https://www.businesswire.com/news/home/20240604819927/en/Figure-Markets-Introduces-a-Marketplace-for-FTX-Claims)) | Transparent bids/offers | Public quote/fill history on the board |
| **Cherokee Acquisition** | OTC claim buyer, publishes claim-price charts ([DL News](https://dlnews.com/articles/people-culture/cherokee-among-firms-that-buy-customer-crypto-post-ftx-bankruptcy)) | ~25% bids on Celsius | Instant bid is a real, existing business model |
| **OPNX** | Claims → tokens as margin; shut down ([CoinDesk](https://www.coindesk.com/business/2023/07/14/ftx-celsius-bankruptcy-claims-can-now-be-sold-on-opnx/)) | $13.64 day-one volume | Liquidity alone isn't enough — trust + pricing transparency matter |
| **Bitfinex BFX/RRT** (2016) | IOU token at $1; fully repaid ≈ 8 months; RRTs paid years later ([Bitfinex](https://blog.bitfinex.com/announcements/bitfinex-recovery-right-tokens/)) | — | "Precedent" card: hack IOUs *can* pay out — the hold scenario is real |
| FTX petition-date pricing | #1 complaint: claims frozen at Nov-2022 prices ([Cointelegraph](https://cointelegraph.com/news/ftx-creditor-real-recovery-low-as-9-inflated-crypto-prices)) | — | Passport shows **USD at hack time AND today's value** of the same assets |
| Kroll breach | Claims-agent leak → phishing of creditors ([Fortune](https://fortune.com/crypto/2023/08/29/ftx-customers-kroll-hack-phishing-emails-bankruptcy-proceedings/)) | — | Anti-phishing banner; minimal personal data; verify page |

**Open-source gap:** no repo found that values attacker wallets live or runs a tokenized hack-claims market (search, not proof). Closest building blocks: [DeFiHackLabs](https://github.com/SunWeb3Sec/DeFiHackLabs) (exploit evidence), [solana-actions](https://github.com/solana-developers/solana-actions) (Blinks SDK), SlowMist MistTrack reports ("where the money is").

## Builder Kit — avoid looking like a reskin
Kit recipes are a tokenized-stock/RWA **screener**. Owed must not look like a screener. Borrow only the pattern: a **"Show the API" toggle** that reveals which CoinGecko endpoint + timestamp powers each number. Kit-highlighted endpoints we can add: `/onchain/wallets/{address}/pnl` (attacker wallet PnL), token info (GT Score, authorities, holders).

## Insights → where they land in the build
| # | Insight | Planned | Status (Dec 13) |
|---|---|---|---|
| 1 | Four-way comparison: **Owed pays now · DEX exit · Redeem now (if any) · Hold (scenario range)** | Day 4–5 | Built: the offer screen shows Owed now, DEX exit, redeeming today and the hold range |
| 2 | Fair value = probability-weighted, every component editable + sourced (AR.ca-style) | Day 4 | Built: every component sourced and shown as a labelled assumption; editing them in the UI is next |
| 3 | Passport shows USD **at hack** and **today**; evidence-quality tier | Day 3 | Evidence tier built (verify page); "value today" on the passport is next |
| 4 | "Where the stolen money is": held / bridged / mixed / frozen, valued live by CoinGecko | Day 4 | Built: held now (live), frozen (Recovery progress), bridge route per wallet; capped at the reported attacker take |
| 5 | "Show the API" toggle + attribution chip on every number (CoinGecko at the centre) | Day 5 | Built: attribution next to every number; endpoint + timestamp listed under Sources on each incident page |
| 6 | "Selling forfeits future recoveries" + Bitfinex precedent card | Day 5 | "You give up any future recovery" on the offer; Bitfinex precedent card is next |
| 7 | Public quote/fill history on the board | Day 7 | Built: "Recently bought" on the board |
| 8 | Anti-phishing: canonical Blink domain, "we never DM you / ask for seed phrases" | Day 5, 7 | Built (Dec 13): footer warning, "Owed never DMs you or asks for a seed phrase" |

## Legal framing (put in UI footer + README)
Devnet demo, test USDC only. Not an offer to buy or sell securities. The claim NFT is **not** a legal transfer of claim rights (recovery programs/courts may not recognise transfers). Not financial advice; all fair values are estimates. Owed never sends to or receives from attacker or sanctioned wallets (read-only tracking).
