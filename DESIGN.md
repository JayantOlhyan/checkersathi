# CheckerSathi design foundation
Version 1.0 · 22 December 2026 · Source: master prompt section 12 and the four screen studies

## 1. Brief
User: an Indian school teacher with a stack of papers and an Android phone. Primary action: check a paper. Calm, exact, on the teacher's side. Never feels like a dashboard or an AI product.

## 2. Direction
A marked notebook on a teacher's desk: cream paper, deep green ink, amber only where a decision is waiting. Light mode only.

## 3. Typography
| Role | Family | Weight | Size | Leading |
|---|---|---|---|---|
| Display | Source Serif 4 (OFL, bundled) | 640 | clamp 36–72px | 1.06 |
| App heading | Source Serif 4 | 640 | 26–34px | 1.15 |
| Body, UI | Avenir Next, then system | 400–600 | 16–18px | 1.55 |
| Secondary | same | 400 | 14–15px | 1.5 |
| Hindi | Noto Sans Devanagari (OFL, bundled) | 400–700 | same | 1.7 |
| Pupil's handwriting | Kalam (OFL, bundled) | 400 | sample paper only | – |

The brief says "Georgia or licensed equivalent". Android has no Georgia, so Source Serif 4 is bundled. TeacherSathi uses it too.

## 4. Colour
| Token | Hex | Use |
|---|---|---|
| canvas | #FCF9EF | page |
| surface | #FFFEFA | inputs, paper-adjacent panels |
| ink | #062D23 | text (14.0:1 on canvas) |
| soft | #48635A | secondary text (6.2:1) |
| line | #D9DECF | dividers |
| control | #7C9087 | input borders (3.2:1) |
| forest | #073B30 | primary button |
| action | #08724B | links, focus |
| sage | #E5F2E6 | selected, confirmed |
| lime | #BBF099 | secondary button, always with ink text |
| amber | #FFD25B | needs attention, always with ink text and words |
| red pencil | #B3261E | destructive actions and errors only, never for a pupil's marks |

## 5. Components
Radius 14px controls, 18px panels. 1px borders. No shadows except the sheet of paper. Buttons are 48px tall; the shutter is 76px. One primary button per screen. Every status has an icon and a word.

## 6. Signature motifs
The sheet of ruled paper with a red margin. The sprig-and-tick mark. The amber underline on the line that needs a decision.

## 7. Motion
Press: scale 0.97. State changes: 180ms ease-out, opacity and transform only. CSS transitions, not a library, to keep the landing page light. `prefers-reduced-motion` turns movement off.

## 8. Grid
8px rhythm. Gutters 16px phone, 24–32px tablet. Public content max 1200px.

## 9. Don'ts
No gradients, decorative charts, emoji icons, counters, testimonials or accuracy claims. No red cross on partial credit: say "Partial". Tokens live in `app/globals.css`.
