# DESIGN.md — Owed visual design and UX spec

> **v2 visual direction (Dec 9, 2026) — "Ledger paper".** The dark "night-time finance" look read as a generic AI template, so the
> visuals moved to ink on warm paper (`#F6F3EC`), an editorial serif (Newsreader, regular weight, italic for the money line) for
> headlines and big numbers, Instrument Sans for text, hairline borders, 24px cards, black pill buttons, one soft warm wash in the
> hero with live data cards floating around the headline (inspired by Steep via refero.design, plus Mercury/Coinbase/Cohere discipline).
> Colour **meanings** below still hold (mint = received, coral = lost, amber = estimate, violet = verification/PQ, PAID stamp);
> only the values changed to deep inks that read on paper. Tokens live in `app/globals.css`.
> **Landing story (Dec 9): night → dawn → day.** The visitor just lost money, so the landing opens in the dark (`.night` token
> scope: same tokens, night values; red alarm glow, live loss numbers, incident tape). Scrolling ("See the way out") passes
> through a sunrise band ("There's a way out.") where a light rises and the PAID stamp lands on the sample claim, then the
> page settles into paper/daylight for how it works, incidents and trust. The header follows (dark over dark areas).
> References: Apple's black-stage hero, Brex's dark/light bookends, Steep's paper. Reduced motion: static, fully lit.


> For Claude Code. Read with `CLAUDE.md`. Build the UI exactly to this spec; if something here conflicts with
> accessibility or usability, tell Shurik and propose a fix instead of silently changing it.

---

## 1. The feeling we want

**"Night-time finance, with a wink."** Owed deals with something painful (people lost money in a hack), so it must feel
**trustworthy, calm and precise** like a good finance app — but also **light and friendly** so it doesn't feel like a
courtroom. Think: a clean dark trading app, with a few playful details that make people smile.

Three words: **Clear. Calm. Cheeky.**

- **Clear:** big numbers, plain words, one main action per screen.
- **Calm:** dark background, lots of space, no flashing red alarms, no clutter.
- **Cheeky:** claims look like **IOU tickets** (perforated edge, stamp), money "drops" in when you get paid, small
  friendly copy ("Your claim, now with a price tag.").

### Solana flavour — evoke, don't copy
Use a **deep night background with a violet + mint pairing** that feels at home in the Solana ecosystem.
**Do not** copy Solana's logo, its official gradient, or its wordmark. **No gradient washes** anywhere
(a single subtle glow behind the hero ticket is the maximum).

---

## 2. Design tokens (put these in `tailwind.config` + CSS variables)

### Colours (all contrast-checked on the dark backgrounds)
| Token | Hex | Use | Contrast notes |
|---|---|---|---|
| `ink` (background) | `#0E0C15` | Page background | — |
| `surface` | `#181522` | Cards, panels | — |
| `surface-2` | `#221E2F` | Raised cards, inputs, table rows on hover | — |
| `line` | `#2E2940` | 1px borders, dividers | decorative only |
| `text` | `#F5F3FA` | Main text | 17.6:1 on ink |
| `text-muted` | `#A9A3BD` | Secondary text, labels | 8.0:1 on ink, 6.7:1 on surface-2 |
| `text-faint` | `#8A84A0` | Tiny captions, attribution | 5.0:1 on surface (min 12px) |
| `mint` (primary / money) | `#3DF2A0` | Primary buttons, USD received, "verified", positive values | 13.3:1 on ink; **button text = `ink`** |
| `violet` (secondary / Solana nod) | `#A78BFA` | Secondary buttons, links, post-quantum badge, focus ring | 7.1:1 on ink; **button text = `ink`** (white on violet fails) |
| `amber` (caution) | `#FFB547` | Assumptions, estimates, "unverified" | 11:1 on ink |
| `coral` (loss / risk) | `#FF6B8A` | Amount lost, risk warnings, errors | 7.1:1 on ink |
| `stamp` (playful highlight) | `#FFE066` | "PAID" stamp, celebratory moments only | ink text on it: 14.9:1 |

Rules:
- **Money you get = mint. Money lost = coral. Guesses/assumptions = amber.** Never swap these meanings.
- Colour never carries meaning alone: always pair with a word or icon ("Verified ✓" as an SVG check, "Estimate").
- No pure black, no pure white.

### Typography (Google Fonts)
| Role | Font | Weights |
|---|---|---|
| Headings, big numbers | **Space Grotesk** | 500, 700 |
| Body, UI | **Inter** | 400, 500, 600 |
| Addresses, hashes, tx signatures, token amounts in tables | **JetBrains Mono** | 400, 500 |

Scale (desktop / mobile):
- Display (hero headline): 64 / 40px, Space Grotesk 700, line-height 1.05, letter-spacing -0.02em
- H1: 44 / 32 · H2: 32 / 24 · H3: 22 / 20 (Space Grotesk 700)
- **Big money number**: 56 / 40px Space Grotesk 700, tabular numbers (`font-variant-numeric: tabular-nums`)
- Body: 16px Inter 400, line-height 1.55 · Small: 14px · Caption: 12px (minimum)
- Always use tabular numbers for any figure in tables or side-by-side comparisons.

### Spacing, radius, elevation
- Spacing scale: 4, 8, 12, 16, 24, 32, 48, 64, 96 px. Sections are separated by 96px (desktop) / 64px (mobile).
- Max content width: 1200px, centred, 24px side padding (16px on mobile).
- Radius: buttons and inputs **14px**, cards **20px**, pills/badges **999px**, IOU ticket **20px** with perforation.
- Elevation: no heavy shadows. Cards = `surface` + 1px `line` border. Raised = `surface-2`. Only the hero ticket gets
  one soft violet glow (`0 0 80px rgba(167,139,250,0.18)`).

### Icons
- Thin stroke icons (Lucide is fine), 1.75px stroke, 20px default. **No emoji in the UI.**
- Icon-only buttons need `aria-label`.

---

## 3. Signature elements (what makes Owed recognisable)

### 3.1 The IOU ticket (claim card) — the hero of the brand
Every claim is shown as a **ticket**:
- `surface` card, 20px radius, with a **perforated tear line** (a row of small circles cut out using a dashed border +
  two half-circle notches on the left and right edges) separating the top (hack + claimant) from the bottom (numbers).
- Top: hack name, date, chain chip ("Solana"), claim ID in mono (`OWED-0042`).
- Bottom: **"Verified loss"** (coral, big number) and **"Owed pays you now"** (mint, big number).
- Corner badge: **"PQ-signed"** pill in violet with a small shield-key icon, when the passport is post-quantum signed.
- When sold: a **"PAID" stamp** (`stamp` yellow, rotated -8°, rough-edge border, Space Grotesk 700 uppercase) lands on
  the ticket with a short "thunk" scale animation (see Motion).

### 3.2 Big-number cards
Three side-by-side cards are the core decision UI (on the bid screen):
| Card | Label | Colour |
|---|---|---|
| Sell to Owed now | "Owed pays you now" | mint, primary — visually the strongest |
| Sell on DEX (if a recovery token exists) | "Selling on DEX gets about" | text, with an amber "Estimate" chip |
| Hold | "If you wait (scenarios)" | text, shows a range "$A – $B", amber "Assumptions" chip |
Each card: label (14px muted) → big number (56px) → one plain-English sentence → "How we got this" link that expands the
inputs with sources.

### 3.3 Source chips
Every CoinGecko-sourced number gets a tiny chip under/next to it: **"Data provided by CoinGecko"** (12px, `text-faint`,
links to https://www.coingecko.com) plus a timestamp ("as of 14:02 UTC"). Make it a reusable
`<CoinGeckoAttribution time=... />` component. Full CoinGecko rules and patterns: section 3.5.
Every onchain fact gets a **"View tx ↗"** link to the devnet explorer.

### 3.4 Status pills
- `Verified` (mint text on `surface-2`, check icon) · `Estimate` / `Assumption` (amber) · `Unverified` (amber, dashed
  border) · `Devnet` (violet outline, always visible in the top bar) · `PQ-signed` (violet).

### 3.5 CoinGecko elements (show the sponsor's data proudly — and correctly)
CoinGecko data is the engine of Owed, so make it **visible and familiar**, using CoinGecko's official attribution and
the data patterns crypto users already know from CoinGecko — drawn in Owed's own style.

**A. Official attribution (follow the rules exactly)**
- Source of truth: CoinGecko Attribution Guide https://brand.coingecko.com/resources/attribution-guide and Branding Guide
  https://www.coingecko.com/en/branding . Download logos only from the official Brand Kit
  (https://brand.coingecko.com/resources/brand-kit) and store them in `public/brand/coingecko/`.
- **Text attribution** — use one of their approved phrasings, linked: "Data provided by CoinGecko", "Price data by
  CoinGecko", "Source: CoinGecko", or "Powered by CoinGecko API" (link to https://www.coingecko.com/en/api/).
- **Logo attribution** — the official logo **plus** the words "Data powered by" or "Price data provided by" next to it.
- **Don't:** change the logo's colour, squash it, recreate it in another font, outline it or fill it with images. On our
  dark background use the official light/white logo version from the Brand Kit if one is provided; if not, place the
  standard logo on a small light rounded plate (`#F5F3FA`) rather than recolouring it.
- **Never imply a partnership or endorsement.** No "official partner", "endorsed by CoinGecko", "CoinGecko-approved".
  Correct wording: "Powered by CoinGecko API". Write "CoinGecko" with that exact letter case.
- Where it appears:
  - **Landing:** a "Powered by CoinGecko API" logo strip in the "Why trust the numbers" section.
  - **Every data panel:** the text chip (section 3.3) in the panel footer.
  - **Blink card image and the README:** "Data powered by" + logo.

**B. CoinGecko-style data patterns (familiar to every crypto user)**
| Pattern | Where in Owed | Data (CoinGecko API) |
|---|---|---|
| **Token icons** next to every asset name + symbol | Claim Passport table, stolen-funds table, recovery-token panel | token/coin `image` URLs from the API |
| **% change pills** 1h / 24h / 7d with ▲▼ icon and sign ("+4.2%" / "−16.0%") — mint up, coral down | Protocol token row, recovery token panel | `/coins/markets`, onchain token/pool data |
| **7-day sparkline** (small line, no axes, mint if up over the period, coral if down) | Token rows on hack page | market chart / pool OHLCV |
| **Market table** layout: icon+name · price · 24h % · 7d % · market cap · volume · 7d sparkline | "Assets involved" table on the hack page | `/coins/markets` |
| **GT Score badge** ("GT Score 54/100", ring progress) labelled "via GeckoTerminal" | Recovery-token panel | `/onchain/.../tokens/{address}/info` (`gt_score`) |
| **Security checks row**: Mint authority · Freeze authority · Honeypot — each with a check/cross icon and word | Recovery-token panel; any token in a passport | token info (`mint_authority`, `freeze_authority`, `is_honeypot`) |
| **Holder distribution bar**: Top 10 / 11–20 / 21–40 / Rest, segmented bar with legend | Recovery-token panel ("Who holds the claims?") | token info holders distribution, `/top_holders`, `/holders_chart` |
| **Category chips** (e.g. "Solana Ecosystem", "Perpetuals") | Hack header (protocol token) | coin `categories` |
| **"View on CoinGecko ↗" / "View on GeckoTerminal ↗"** links | Every token name and pool | coin page / GeckoTerminal pool URL |
| **"Why it moved"** short note (only if the endpoint is available on our plan; label it as CoinGecko AI insight) | Protocol token after the hack | AI Coin Insights |

Rules for these patterns:
- Draw them in **Owed's tokens** (mint/coral/amber, Space Grotesk numbers, our radii) — familiar shapes, our look.
  Don't copy CoinGecko's site layout, colours or green as our brand.
- Every pattern shows its source chip and timestamp; if the data is missing, show "Unavailable" in `text-faint`,
  never a placeholder number.
- Up/down is never colour-only: always the ▲/▼ icon and the +/− sign.

### 3.6 Playful touches (keep them small)
- Empty state for "no claims yet": a lonely ticket illustration (simple line drawing) — "No claims yet. Lucky you."
- Loading states use friendly copy: "Counting what the hackers took…", "Asking CoinGecko for prices…",
  "Printing your IOU…".
- Success screen copy: "Paid. The waiting is our problem now."

---

## 4. Motion
- Default transitions: 150–200ms ease-out on hover/focus/colour.
- **Payout moment** (the demo highlight): when the sale confirms → the PAID stamp drops onto the ticket (scale 1.4 → 1,
  rotate, 250ms, slight overshoot) → the mint number counts up from 0 to the amount (600ms) → a few small mint coin
  shapes fall behind the card (≤1s, once).
- Big numbers count up the first time they appear (400ms).
- **Respect `prefers-reduced-motion`:** no count-ups, no falling coins, stamp just appears.

---

## 5. Components (build these first, reuse everywhere)
- `Button` — primary (mint bg, ink text), secondary (violet bg, ink text), ghost (transparent, text colour, line border).
  Height 48px (min touch target 44px), padding 0 20px, 14px radius, Inter 600 16px. Visible focus ring: 2px violet,
  2px offset. Disabled: 40% opacity + `aria-disabled`.
- `Card`, `Ticket`, `BigNumber`, `StatusPill`, `CoinGeckoAttribution`, `TxLink`, `AddressMono` (truncated `dfxQ…iLtw`
  with copy button), `AssumptionSlider` (for p_pledges / p_funds with labels), `Table` (tabular nums, sticky header,
  horizontal scroll on mobile), `Toast`, `WalletButton` (styled to match, shows short address when connected).
- Real `<button>`, `<a href>`, `<label>` + `<input>` — never clickable `<div>`s.

---

## 6. Screens

### 6.1 Top bar (all pages)
Left: **owed** wordmark (Space Grotesk 700, lowercase) with a tiny ticket icon. Middle: Hacks · Claims board · Verify.
Right: `Devnet` pill + Connect wallet button. On mobile: wordmark + wallet button + menu button.

### 6.2 Landing (`/`)
1. **Hero** (two columns, stacks on mobile):
   - Left: headline **"Lost money in a hack? Get paid today."**; sub: "Owed turns your hack claim into cash now. Every
     loss verified and priced with CoinGecko data, settled in seconds on Solana."; buttons **Check my claim** (primary)
     and **Browse claims** (ghost).
   - Right: one large **IOU ticket** (labelled "Sample claim") with the PAID stamp, slightly tilted (-3°), with the
     soft violet glow.
2. **How it works** — three numbered steps in cards: "1 · Prove your loss", "2 · See what it's worth",
   "3 · Get paid in 60 seconds". One sentence each.
3. **Hacks we cover** — cards per seeded hack: name, date, chain chip, total lost (coral), "Recovered so far" progress
   bar (mint fill on `surface-2` track, % label), and **View recovery outlook →**. Real data only; sources linked.
4. **Why trust the numbers** — three small points: "Priced by CoinGecko at the moment of the hack", "Settled onchain,
   every step has a tx link", "Post-quantum signed Claim Passports — verify any claim yourself". Under them, the
   "Powered by CoinGecko API" logo strip (section 3.5 A).
5. **Footer** — "Devnet demo — test USDC only. Not financial advice. Not a legal transfer of claims.", Data by
   CoinGecko, GitHub link, Long Tail hackathon link.

### 6.3 Hack page — Recovery Outlook (`/hack/[id]`)
- Header: hack name, date, chain, total lost (coral big number), sources, protocol token's category chips.
- **Assets involved**: CoinGecko-style market table (section 3.5 B) for the protocol token and the main stolen assets —
  icon, price, 24h/7d % pills, market cap, volume, 7d sparkline.
- **Recovery progress**: one wide bar: recovered so far (mint) · pledged but not paid (violet, striped) · still missing
  (track). Legend with amounts + sources.
- **Where the stolen funds are now**: table of attacker wallets (AddressMono, network chip, holdings value **live**,
  last movement "3 days ago", source link) + total "Stolen funds still visible: $X". CoinGecko attribution.
- **Recovery token market** (if any, e.g. DFX): price per $1 of claim with 24h % pill, liquidity, 24h volume, holders,
  small line chart (OHLCV), **GT Score badge**, **security checks row**, **holder distribution bar**, "View on
  GeckoTerminal ↗", and a "Selling 100k DFX here would cost about X% in slippage" callout (amber "Estimate").
- **Protocol health**: protocol token price and drawdown since hack.
- Sticky bottom bar (mobile) / right panel (desktop): **"Were you affected? Check my claim →"** primary button.

### 6.4 Claim flow (`/claim/new`) — a 4-step stepper
Stepper at the top: ① Connect ② Your loss ③ Your offer ④ Paid. One step visible at a time.
- **② Your loss — Claim Passport:** the ticket at the top (claim ID, hack, wallet), then a table: asset (token icon +
  name + symbol) · amount · price at hack ("CoinGecko price, Apr 1 2026 14:02 UTC") · USD value · source tx. Total "Verified loss" in coral. Warnings (unpriced assets) in
  an amber box — never hidden. Button: **See my offer**.
- **③ Your offer:** the three big-number cards (3.2). Under them: "How we priced this" accordion with every input,
  its source and the assumption sliders. Buttons: **Accept $X now** (primary, full width on mobile) and
  **List it instead** (ghost). "Not financial advice" caption right under the buttons.
- **④ Paid:** ticket with PAID stamp animation, "+$X test USDC" counting up in mint, explorer link, buttons
  **Verify my passport** and **Share my story** (copy text, no auto-posting).

### 6.5 Claims board (`/board`)
Grid of tickets (3 columns desktop, 1 mobile). Filters: hack, size, PQ-signed only. Each ticket: verified loss, ask
price, Owed estimate, discount %, **Buy claim** (secondary) and a "Share as Blink" icon button.

### 6.6 Verify (`/verify/[id]`)
- Centered card: big result — **"Signature valid ✓"** (mint) or **"Signature invalid ✕"** (coral).
- Rows: passport hash (mono, copy), scheme "Falcon-512 (post-quantum)", Owed public key link, memo tx link, created at.
- Button: **Try to tamper** (ghost) → changes one digit and re-verifies → shows invalid. Then **Reset**.
- One-line explainer in muted text: "Claims can take years to pay out. We sign every passport with a post-quantum
  scheme so its proof still holds when today's signatures don't."

### 6.7 Blink card (Solana Action image)
1200×630 image rendered server-side: ticket layout — "Owed claim · Drift hack" / "Verified loss $X" (coral) /
"Ask $Y" (mint) / "PQ-signed" pill / owed wordmark / bottom-right "Data powered by" + official CoinGecko logo.
Button label in the action: **Buy this claim**.

---

## 7. Copy and tone
- Plain English, short sentences, second person ("you lost", "we pay"). No jargon on the main path; technical detail
  lives in "How we got this" expanders.
- Empathetic but not dramatic: "That's a rough one." is fine; avoid "devastating", "catastrophic".
- Numbers: `$12,400` (no decimals over $1,000), `$0.0165` for token prices, percentages to 1 decimal.
- Always label estimates as estimates. Never say "guaranteed", "fair price" or "quantum-safe app".

## 8. Responsive and accessibility checklist
- Works from 360px to 1440px; stepper becomes "Step 2 of 4" on mobile; tables scroll horizontally in a box.
- Text contrast ≥ 4.5:1 (all tokens above pass on their intended backgrounds); 12px minimum text size.
- Keyboard: every action reachable with Tab, visible focus ring, Escape closes dialogs.
- Screen readers: big numbers have full text labels ("Verified loss: twelve thousand four hundred dollars" via
  `aria-label` on the figure group); charts have a text summary.
- `prefers-reduced-motion` respected (section 4).
