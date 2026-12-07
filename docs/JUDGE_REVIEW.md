# Owed, judged as a Long Tail judge would (self-review, Dec 7 2026)

**How judging works.** No public scoring algorithm or AI rubric exists for Long Tail. I searched Superteam Earn,
CoinGecko and GitHub on Day 7 and again on Dec 7, and found nothing. Judges score submissions by hand on the
five criteria on the track page, through the track's lens:
*"are the numbers right, and is the risk handled?"* Projects with no working build, only token use of
CoinGecko, a reskinned template, leaked keys or fabricated results are dropped before scoring.

Scores are out of 10: **today** is what a judge would see if we submitted now, **after** is once the open items are done.

| Criterion | Today | After | Why |
|---|---|---|---|
| Usefulness | 8 | 9 | A real, specific user: hack victims holding a claim that pays years from now. The pitch borrows a proven traditional-finance market (bankruptcy-claims trading). Real-user quotes would lift it. |
| CoinGecko data at work | 7 | 9 | CoinGecko drives every number: loss priced at the hack minute, attacker wallets valued live, DEX depth sets the bid. Without the Analyst key the wallet endpoints and >365-day history show "unavailable", which loses points. |
| Execution | 6 | 9 | Runs end to end on devnet, with 112 tests and attack scripts. **Judges can't run it yet: no live URL.** That is the biggest single risk. |
| Solana integration | 9 | 9 | Claim NFTs (Metaplex Core), atomic two-signer sale, escrowed P2P buy, memo anchors, Actions/Blinks, wallet proofs. Hard to beat in this track. |
| Design & demo | 7 | 9 | Distinctive IOU-ticket look, sources on every number, mobile-friendly. Motion added today. **No video yet** (it is required). |

## What a sceptical judge will ask, and our answer
1. **"Why not just sell DFX on the DEX?"** For a big claim the DEX pools are thin; Owed shows *bid vs DEX exit*
   side by side, from CoinGecko pool data. Also, most hacks (Slope, Cetus) have no recovery token at all.
   → Make this the centrepiece of the video (beat 4 below).
2. **"Who funds the bid?"** Devnet pool today. The model is conservative (40% risk discount, capped by pool size) and
   every input is on screen. → Say it plainly in the video and README limits.
3. **"Is a claim legally transferable?"** Not claimed. The README says "not a legal transfer of claims". The product is
   the pricing + settlement rail; legal wrappers are future work. → Keep as is (honest).
4. **"Are the numbers right?"** Every number links to its source; the passport prices each asset at the hack minute;
   /verify lets anyone check it. → Show the tamper demo.
5. **"Is it secure?"** SECURITY.md + scripted attacks (e.g. passing an escrow tx off as a sale was found and fixed).

## Gaps found in this review and status
| Gap | Who | Status |
|---|---|---|
| No live URL | Shurik deploys on Vercel; I verify | Waiting |
| Analyst key not set (wallet endpoints, old history) | Shurik claims key; I verify | Waiting (claim by Dec 12) |
| No demo video | Shurik records from `docs/DEMO_SCRIPT.md` | Script ready |
| Unknown links showed the plain Next.js 404 | Me | **Fixed**: branded "VOID" ticket for unknown pages, claims and passports |
| Landing felt static | Me | **Fixed**: hero ticket tilts towards the pointer and floats, PAID stamp lands a beat late, receipt-tape ticker of real incidents, recovery bars fill in, sections fade in on scroll. All motion is off for users with "reduce motion" set. |
| CoinGecko endpoints built but unused (top holders, pool trades) | Me, after the key | Add DFX holder concentration once the key lets me test it live; never blind |
| Screenshots show the dev badge | Me, after deploy | Retake on the live site |
| No real users yet | Shurik | Ask 2–3 Drift victims (DMs / Drift Discord) to try it |
