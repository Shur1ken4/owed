# Motion scenarios for Owed (Higgsfield / Seedance 2.0)

> Background and explainer videos for the website and the demo video. Generated in Higgsfield (Seedance 2.0),
> then placed on the site as muted, looping, decorative backgrounds.
> The look follows DESIGN.md: "Night-time finance, with a wink". **Clear. Calm. Cheeky.**

---

## 1. The story in one line
**Something valuable leaks out of the dark → what's left is a paper IOU → Owed reads it, prices it, and stamps it PAID.**

This is universal: no protocol, no chain, no hacker cliché. It works for any hack, scam or crash. Drift appears
only in the live data on screen, never in the videos.

## 2. Rules for every clip (so we stay on-brand and within the hackathon rules)
| Rule | Why |
|---|---|
| **No logos at all** in generated video: no CoinGecko, no Solana, no protocol, no exchange logos | Brand guidelines: CoinGecko's logo must be the official file, never AI-redrawn. Solana's logo/gradient must not be copied (DESIGN.md §1). |
| **No readable text or numbers** in the video. The ticket face is blank with soft embossed lines | AI video garbles text, and an invented "$" amount would look like fabricated data. Real numbers come from the live page on top of the video. |
| **No hooded hackers, skulls, alarms, flashing red, or glitch effects** | DESIGN.md: calm, not dramatic; no flashing red alarms. |
| Colours as materials and light: ink `#0E0C15` background, mint `#3DF2A0` = money you receive, coral `#FF6B8A` = money lost, violet `#A78BFA` = verification / post-quantum, PAID stamp yellow `#FFE066` | The same colour meanings as the UI. |
| **No gradient washes.** One soft violet glow behind the ticket is the maximum | DESIGN.md §1 |
| Background loops leave **empty dark space for the headline** (left two-thirds) | The text must stay readable. |
| Slow camera, slow objects (≤ 1 km/h). Seamless loop: the last frame matches the first | It's a background, not a trailer. |

## 3. Where each clip goes
| # | Clip | Where on the site | Length | Type |
|---|---|---|---|---|
| A | **Night ledger** — the IOU ticket floating in the dark | Landing hero background (behind the headline) | 10 s loop | Background |
| B | **The leak** — how a hack happens (abstract) | "How it works" step 1 + opening of the 3-min demo video | 15 s | Explainer |
| C | **Read, price, stamp** — how Owed works | "How it works" steps 2–3 + demo video | 15 s | Explainer |
| D | **Following the money** — stolen funds spreading out like a river delta | Hack page header (behind the "Stolen funds now" panel) | 10 s loop | Background |
| E | **Ticket out** — a ticket slides out of a slot | Connect-wallet / "Check my claim" moment and page transition | 5 s | Micro-moment |

**Not video, on purpose:** the real **payout moment** (the PAID stamp drop, the mint count-up, the coins after a real
devnet sale) stays a **code animation**. It must happen exactly when the real transaction confirms and show the
real amount. A pre-rendered video can't do that honestly.

## 4. Production workflow (morning, with the Higgsfield MCP)
1. **Day 5 builds the `Ticket` component first.** We screenshot it (blank face, perforated edge, -3° tilt) and
   upload it as `@image1`, so every clip shows *our* ticket shape. Prompts A, C and E use `@image1`.
2. Generate each clip at **16:9** (desktop). Also generate A and D at **9:16** (mobile), using the same prompt with
   "vertical 9:16 frame, ticket in the lower third".
3. Make 2–3 takes each and pick the calmest one. Check the loop seam for A and D.
4. Export and compress: MP4 (H.264) + WebM, 1920×1080, **≤ 2.5 MB per loop**, plus a still **poster frame** (JPG).
5. On the site: `<video autoplay muted loop playsinline aria-hidden="true" poster=…>`, with a 60% ink overlay so text
   contrast passes. **`prefers-reduced-motion` → show the poster only.** Lazy-load anything below the fold.
6. Credit line in the README: "Background motion generated with Higgsfield (Seedance 2.0)". The clips are decorative,
   and no data in them.

---

## 5. Prompts (paste one per generation)

### A. Night ledger — landing hero loop (10 s, seamless)
```
SCENE CONTEXT
A single paper IOU ticket floats alone in a calm, dark, endless space at night. It is the only object in the scene. Seamless 10-second loop for a website background.

ACTIVE REFERENCES
@image1: one rectangular IOU ticket card with rounded corners and a perforated tear line of small round holes across its right third; blank face with faint embossed horizontal lines in place of text. 100% matches the reference.

LOCATION MAP
Foreground: empty. Midground: the ticket, placed on the right third of the frame at eye level. Background: deep ink-violet darkness (#0E0C15) with sparse, out-of-focus specks of dust at 6–10 meters depth. The left two-thirds of the frame stay dark and empty as negative space.

FIRST FRAME / BLOCKING
The ticket is already in frame on the right third, tilted 3° counter-clockwise, facing the camera at a gentle 15° angle, hovering in place.

FORMAT MODE
One continuous shot, the camera does not cut on its own. The last frame matches the first frame for a seamless loop.

OPTICS
Medium shot of the ticket, 29° portrait compression, soft shallow depth of field, background specks rendered as round soft bokeh.

CAMERA
Locked-off tripod height at ticket level with a very slow push-in of 0.3 km/h for 5 seconds, then an equally slow ease back to the start position by 10 seconds. Soft highlight roll-off, deep clean blacks.

ACTION
The ticket bobs up and down by 1 centimeter over 5 seconds and turns 4° on its vertical axis, then returns to its starting pose by 10 seconds. Tiny mint-green dust motes rise slowly at 0.2 km/h through the beam of rim light behind it.

PHYSICS
The ticket behaves like thick matte card stock: rigid, a slight paper weight, a soft contact shadow on the darkness below. Dust motes drift with slow, even buoyancy.

LIGHTING
A single soft violet glow (#A78BFA) behind and slightly above the ticket creates a thin rim light on its top and right edges. A faint cool key light from camera-left at 10% intensity reveals the paper texture and the embossed lines. Everything else stays dark. White balance 5600K.

COLOR GRADE
Ink-violet black background, warm off-white paper ticket, violet rim glow as the only accent, a few mint-green dust motes catching the glow. Low contrast, calm, premium.

STYLE
Photoreal product cinematography, quiet and minimal, fine film grain, 8K detail.

OUTPUT SETTINGS
16:9, real time, 10 seconds, seamless loop.

POSITIVE LOCKS
The ticket face stays blank with embossed lines only. The ticket stays on the right third the whole time. The left two-thirds stay dark negative space. Exactly one ticket in frame. Motion stays slow and steady from the first frame to the last.
```

### B. The leak — how a hack happens (15 s explainer)
```
SCENE CONTEXT
An abstract, calm visual metaphor for a crypto hack: a glass vault full of glowing coins in a dark room slowly leaks its coins through a thin seam, until only a single paper IOU ticket is left inside. No people.

LOCATION MAP
Foreground: polished dark floor reflecting faint light. Midground: a cube-shaped glass vault, as tall as one human, standing at the center of the frame, filled with small round coins that glow soft mint green. Background: deep ink-violet darkness (#0E0C15), haze visible at 12 meters depth.

FIRST FRAME / BLOCKING
The vault is already centered and full, the coins resting in a heap that reaches two-thirds of its height. A hairline seam is visible on the vault's right edge.

FORMAT MODE
Timed multishot, cuts only at the specified points, the camera does not cut on its own.

OPTICS
0.0s to 6.0s — wide shot, 47° neutral perspective, no drift mid-segment.
6.0s to 10.0s — close-up on the seam, 18° portrait, no drift mid-segment.
10.0s to 15.0s — wide shot, 47° neutral perspective, no drift mid-segment.

CAMERA
Eye-level at vault height, operator on the shadow side at camera-left. A slow dolly-in of 0.5 km/h in the first segment; static in the second and third. Smooth highlight roll-off.

ACTION
0.0s to 6.0s — a thin thread of coral light (#FF6B8A) appears along the seam on the vault's right edge; coins begin slipping through it one by one and stream away to the right into the darkness along the coral thread, steady and silent.
6.0s HARD CUT
6.0s to 10.0s — close on the seam: coins slide through the gap in a steady line, each one dimming from mint to grey as it passes into the dark.
10.0s HARD CUT
10.0s to 15.0s — wide again: the vault is now empty and dim, the coral thread fades out, and a single off-white paper IOU ticket with a perforated edge drifts down slowly at 0.5 km/h and settles flat on the vault floor, catching a soft violet rim light.

PHYSICS
Coins have weight: they tumble with real inertia, clink softly on glass, and leave faint reflections on the floor. The ticket falls like light card stock, swaying gently left and right before landing.

LIGHTING
The coins are the main light source inside the vault and glow mint. As they leave, the scene darkens step by step: 100% brightness at 0s, 60% at 6s, 25% at 10s. The final ticket is lit by a single soft violet glow (#A78BFA) from above-behind. White balance 5600K.

COLOR GRADE
Ink-violet darkness; mint glow as value, coral thread as loss, violet as the calm final light on the ticket. Low contrast, quiet.

AUDIO
Soft glass clinks and a low, calm ambient hum. No music stings.

STYLE
Photoreal minimal 3D product cinematography, fine film grain, 8K detail.

OUTPUT SETTINGS
16:9, real time throughout, 15 seconds.

POSITIVE LOCKS
No people and no faces in any shot. The vault stays centered in the wide shots. The ticket face stays blank with embossed lines only. The mood stays calm and steady from start to finish.
```

### C. Read, price, stamp — how Owed works (15 s explainer)
```
SCENE CONTEXT
On a dark matte desk surface, a paper IOU ticket is verified by a scanning line of light, then a yellow PAID stamp presses onto it, and small mint-green coins slide into place beside it. Calm, satisfying, precise.

ACTIVE REFERENCES
@image1: one rectangular IOU ticket card with rounded corners and a perforated tear line of small round holes across its right third; blank face with faint embossed horizontal lines in place of text. 100% matches the reference.

LOCATION MAP
Foreground: the edge of a dark matte desk surface (#181522). Midground: the ticket lying flat at the center of the desk, tilted 3° counter-clockwise. Background: deep ink-violet darkness (#0E0C15) with soft haze at 8 meters depth. Light from above.

FIRST FRAME / BLOCKING
@image1 is already lying flat at the center of the desk; the camera looks down at 60° from above.

FORMAT MODE
Sequence of cuts, cuts only at the specified points, the camera does not cut on its own.

OPTICS
CUT 1 — medium shot, 29°. CUT 2 — close-up on the ticket surface, 18°. CUT 3 — medium shot, 29°. No drift mid-segment.

CAMERA
Overhead at 60°, operator axis from camera-left, slow orbit of 0.4 km/h around the ticket in CUT 1; static in CUT 2 and CUT 3.

ACTION
CUT 1 — a thin violet scanning line (#A78BFA) sweeps across the ticket from left to right at 1 km/h, leaving a faint violet grid of fine lines glowing briefly on the paper.
CUT 2 — close on the ticket: the violet grid fades, and three small round mint-green indicator dots light up along the perforated edge one after another.
CUT 3 — a rubber stamp head with a yellow (#FFE066) rectangular face, its printed area a bold rough-edged frame, presses down onto the ticket at a -8° angle with a soft thunk and lifts away, leaving a yellow rough-edged stamp mark; then five small mint-green coins slide in from the right edge and stack neatly beside the ticket.

PHYSICS
The stamp head compresses slightly on contact and the paper dents under it; the ink mark has a slightly uneven rough edge. The coins have weight and settle with a small bounce and a soft clink.

LIGHTING
Soft top key light at 30% intensity, a violet rim from behind the desk, and the mint coins glowing softly. Deep blacks around the desk. White balance 5600K.

COLOR GRADE
Off-white paper, violet verification light, yellow stamp mark, mint coins as the reward. Calm, premium, low contrast.

AUDIO
A quiet scanning hum, one soft stamp thunk, gentle coin clinks.

STYLE
Photoreal macro product cinematography, fine film grain, 8K detail.

OUTPUT SETTINGS
16:9, real time, 15 seconds.

POSITIVE LOCKS
Exactly one ticket throughout, identical in every cut. The ticket face and the stamp mark stay free of letters and numbers: shapes and embossed lines only. No logos. No hands and no people.
```

### D. Following the money — hack page header loop (10 s, seamless)
```
SCENE CONTEXT
A top-down abstract view of stolen funds moving across a dark map: thin glowing threads branch out like a river delta, with small beads of light travelling along them. Some beads stop and turn mint as they are frozen or recovered. Seamless 10-second loop for a website background.

LOCATION MAP
Top-down plane of deep ink-violet darkness (#0E0C15) with a barely visible fine grid of thin lines at 5% brightness. The delta of threads starts at the right edge and spreads across the right half of the frame. The left half stays dark and empty for text.

FIRST FRAME / BLOCKING
The thread network is already visible: one bright coral trunk enters from the right edge and splits into seven thinner branches that fan toward the center of the frame.

FORMAT MODE
One continuous shot, the camera does not cut on its own. The last frame matches the first frame for a seamless loop.

OPTICS
Wide top-down view, 63° observational, rectilinear, no drift.

CAMERA
Directly overhead, locked off, with a very slow lateral drift of 0.2 km/h to the left over 5 seconds and back by 10 seconds. Deep clean blacks.

ACTION
Small coral beads (#FF6B8A) of light travel steadily along the threads from right to left at 0.5 km/h. At three of the branch tips, beads slow down, pause, and change color from coral to soft mint green (#3DF2A0), then hold. New beads keep entering from the right in a calm, even rhythm.

PHYSICS
Beads follow the threads like water following channels, slowing slightly at each fork. The threads have a faint glow and stay perfectly thin.

LIGHTING
The threads and beads are the only light sources; they cast a faint glow on the grid around them. White balance 5600K.

COLOR GRADE
Ink-violet background, coral threads as lost funds, mint as recovered or frozen funds. Low contrast, calm, cartographic.

STYLE
Minimal abstract data-visualisation cinematography, fine grain, 8K detail.

OUTPUT SETTINGS
16:9, real time, 10 seconds, seamless loop.

POSITIVE LOCKS
The left half of the frame stays dark and empty. Threads stay thin and continuous. Everything is shapes and light only: no text, no numbers, no map labels, no logos.
```

### E. Ticket out — connect / "Check my claim" moment (5 s)
```
SCENE CONTEXT
A single paper IOU ticket slides smoothly out of a thin horizontal slot in a dark matte panel and tilts toward the camera, as if being issued to the viewer.

ACTIVE REFERENCES
@image1: one rectangular IOU ticket card with rounded corners and a perforated tear line of small round holes across its right third; blank face with faint embossed horizontal lines in place of text. 100% matches the reference.

LOCATION MAP
Foreground: empty. Midground: a dark matte vertical panel (#181522) filling the frame, with one thin horizontal slot at its center glowing faintly violet from inside. Background: none visible beyond the panel.

FIRST FRAME / BLOCKING
The slot is centered and empty, its violet inner glow visible; the ticket's edge is just touching the slot opening.

FORMAT MODE
One continuous shot, the camera does not cut on its own.

OPTICS
Medium close-up, 29°, shallow depth of field.

CAMERA
Static, eye-level with the slot, operator axis straight on.

ACTION
0.0s to 2.5s — @image1 slides out of the slot toward the camera at 0.8 km/h. 2.5s to 4.0s — it lifts 2 centimeters and tilts 12° toward the camera, its perforated edge catching a violet rim light. 4.0s to 5.0s — it holds still, gently settling.

PHYSICS
The ticket moves like stiff card stock, with a tiny flex as it leaves the slot and a soft deceleration at the end.

LIGHTING
Violet glow (#A78BFA) from inside the slot lights the ticket's underside; a soft cool key from above at 20% intensity. White balance 5600K.

STYLE
Photoreal minimal product cinematography, fine grain, 8K detail.

OUTPUT SETTINGS
16:9, real time, 5 seconds.

POSITIVE LOCKS
Exactly one ticket, its face blank with embossed lines only. The slot stays centered. Smooth, unhurried motion.
```

---

## 6. Demo video (≤ 3 min) — where the clips go
| Time | Picture | Voice-over (plain English) |
|---|---|---|
| 0:00–0:12 | **B — The leak** | "When a crypto protocol is hacked, the money leaks out. What victims are left with is an IOU, and it can take years to pay." |
| 0:12–0:20 | **A — Night ledger** + Owed wordmark (real logo file) | "Owed turns that IOU into cash today." |
| 0:20–2:30 | **Real screen recording** of the live app: pick an incident → Recovery Outlook (stolen funds valued live by CoinGecko) → Claim Passport → Owed bid vs DEX exit → sign → test USDC arrives (explorer link) → Blink → /verify | Real data only. CoinGecko attribution visible. |
| 2:30–2:45 | **C — Read, price, stamp** | "Every loss verified and priced with CoinGecko data. Settled on Solana. Passport post-quantum signed." |
| 2:45–3:00 | **A** again + the "Data provided by CoinGecko" attribution + links | Call to action. |

The real product footage always carries the proof; the AI clips only set the mood.
