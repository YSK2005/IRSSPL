# IRSSPL Global Design System — Deep Slate, Warm Ivory & Vibrant Orange

> **Scope:** Unified across the entire IRSSPL platform — 3D landing page (`/`), navigation bar, Live Hub, public pages, authentication/registration, and all 4 portals (`/student`, `/coach`, `/admin`, `/superadmin`).

## Global Colour Tokens

| Colour | HEX Code | Purpose |
| --- | --- | --- |
| Deep Slate | `#303B3B` | Dark backgrounds, headings, navigation, sidebars, branding |
| Warm Ivory | `#F3F0E8` | Main backgrounds and light sections |
| Vibrant Orange | `#F4510B` | Primary actions, highlights, active states (`#000000` text for WCAG AA contrast) |
| Pure White | `#FFFFFF` | Cards, forms, contrasting text on Deep Slate |
| Pure Black | `#000000` | High-contrast text on Vibrant Orange & dark backgrounds |
| Slate Dark / Light | `#202929` / `#465454` | Supporting dark/hover tones |
| Text Secondary | `#536060` | Muted Deep Slate descriptions |
| Border Light | `#DDDCD5` | Subtle neutral dividers and card borders |

## Typography
- **Hero Headlines:** `Barlow Condensed`
- **Section Headings:** `Sora`
- **Body Text:** `Inter`
- **Stats & Numerals:** `Rajdhani`

## Centralized Sources
- CSS Variables: `apps/public/src/app/theme.css` & `apps/public/src/landing/index.css`
- TypeScript Theme Tokens: `packages/ui/src/theme.ts` (`IRSSPL_THEME`)
