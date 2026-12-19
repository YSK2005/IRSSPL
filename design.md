# IRSSPL — Warm Athletic Editorial UI Design System

## 1. Scope

Applies across the **entire IRSSPL platform**: Landing Page (including 3D roller skate materials), all public pages (`/about`, `/academies`, `/coaches`, `/events`, `/membership`, `/rulebook`, `/certificates`, `/sponsors`, `/spot-register`, `/contact`, `/support`, `/policies`, `/recover`, `/register/**`, `/login`, `/public/verify/[token]`), and all four portals (`/student`, `/coach`, `/admin`, `/superadmin`).

## 2. Permanent Brand Colour Palette

| Token | Value | Purpose |
|---|---|---|
| `--brand-orange` | `#E66B35` | Primary brand identity, landing hero, feature surfaces, CTAs |
| `--brand-chalk` | `#FCF8F5` | Light backgrounds, track curves, nav pills, chalk boot leather |
| `--brand-chestnut` | `#5F1D00` | Headings, dark sidebars, skate side panels/soles, high contrast |
| `--white` | `#FFFFFF` | Forms, tables, crisp content cards |
| `--black` | `#000000` | Accessible dark text on orange buttons/surfaces |
| `--orange-hover` | `#C65325` | Hover state for primary orange |
| `--orange-light` | `#F4A27F` | Light orange gradient start |
| `--orange-tint` | `#FCE8DD` | Soft highlight card backgrounds |
| `--chestnut-dark` | `#421500` | Deep gradient ending |
| `--chestnut-light` | `#82462D` | Secondary accents |
| `--text-secondary` | `#785747` | Supporting metadata & captions |
| `--border` | `#E7D9D0` | Neutral warm borders & dividers |
| `--border-control` | `#947668` | Accessible form borders |

## 3. Landing Page Target Proportions

- **Primary Orange (`#E66B35`)**: ~55% (dominant hero background with architectural grid)
- **Classic Chalk (`#FCF8F5`)**: ~35% (flowing skating-track curves, curved ground plane, pill nav, Login button, `roll.`)
- **Deep Chestnut (`#5F1D00`)**: ~10% (thin track outlines, logo backing, hero typography, active accents)

## 4. 3D Roller Skate Materials

| Component | Colour |
|---|---|
| Main boot body (`leather`, `tongue`) | Classic Chalk `#FCF8F5` |
| Side panels, trim, lining (`panel`, `trim`, `lining`) | Deep Chestnut `#5F1D00` |
| Sole & welt (`welt`, `rubber`) | Deep Chestnut `#5F1D00` / `#421500` |
| Laces & stitching (`lace`, `thread`, `seam`) | Primary Orange `#E66B35` |
| Wheel tyres (`urethane`) | Classic Chalk `#FCF8F5` |
| Wheel hubs & rings (`hub`, `wheelLine`) | Deep Chestnut `#5F1D00` with `#E66B35` accent |
| Bearings & axles (`metal`, `polishedMetal`) | Realistic silver metal |

## 5. Four Artistic Card Families

1. **Signature Orange Card (`.irsspl-card-orange`)**: Primary Orange `#E66B35` gradient with subtle chalk racing curves.
2. **Premium Chestnut Card (`.irsspl-card-dark`)**: Deep Chestnut `#5F1D00` gradient with chalk text and orange track curves.
3. **Clean Chalk Card (`.irsspl-card-clean`)**: White/Chalk surface with `#E7D9D0` border and chestnut typography.
4. **Soft Highlight Card (`.irsspl-card-highlight`)**: Light orange tint (`#FCE8DD`) for notices and contextual tips.

## 6. Typography & Accessibility

- **Headings**: `Barlow Condensed` (promotional), `Manrope` (dashboard/section)
- **Body & UI**: `Inter`
- **Stats**: `Rajdhani`
- Accessible `#000000` or verified contrast on `#E66B35`, `#FCF8F5` on `#5F1D00`, and `#5F1D00` on `#FCF8F5`/`#FFFFFF`.
- Visible `:focus-visible` outlines and `@media (prefers-reduced-motion: reduce)` support.
