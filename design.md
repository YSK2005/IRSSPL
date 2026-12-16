# IRSSPL — Athletic Performance Editorial UI Design System

## 1. Scope & Landing Page Exclusion

- **Protected**: The landing page (`apps/public/src/app/page.tsx` and `apps/public/src/landing/**`) is strictly excluded and must remain visually and functionally unchanged.
- **Included**: Every non-landing public page (`/about`, `/academies`, `/coaches`, `/events`, `/membership`, `/rulebook`, `/certificates`, `/sponsors`, `/spot-register`, `/contact`, `/support`, `/policies`, `/recover`, `/register/**`, `/login`, `/public/verify/[token]`) and all four portals (`/student`, `/coach`, `/admin`, `/superadmin`).

## 2. Global Colour Tokens

Defined in `apps/public/src/app/theme.css`:

| Token | Value | Purpose |
|---|---|---|
| `--brand-orange` | `#F4510B` | Primary brand identity |
| `--orange-bright` | `#FF6D00` | Energetic highlights & gradient starts |
| `--orange-dark` | `#D93600` | Gradient endings & hover states |
| `--brand-slate` | `#303B3B` | Secondary brand identity |
| `--coated-slate` | `#434E4E` | Supporting premium surfaces |
| `--midnight-slate` | `#14282E` | Sidebar & cinematic dark cards |
| `--white` | `#FFFFFF` | Main card surfaces |
| `--ivory` | `#F3F0E8` | Supporting light surfaces & inputs |
| `--background` | `#FAF9F7` | Dashboard & page canvas |
| `--text-primary` | `#101820` | Primary headings & body text |
| `--text-secondary` | `#526060` | Supporting metadata & captions |
| `--surface-accent` | `#FFF0E1` | Soft peach contextual highlights |
| `--border` | `#E2E5E7` | Neutral borders & table dividers |

## 3. Typography

- **Editorial & Promotional Headings**: `Barlow Condensed` (700–900)
- **Dashboard & Section Headings**: `Manrope` (600–800)
- **Body & Interface Text**: `Inter` (400–700)
- **Sports Statistics & KPIs**: `Rajdhani` (600–700)

## 4. Five Artistic Card Families

1. **Signature Orange Card (`.irsspl-card-orange`)**: Diagonal racing stripes + orange gradient, circular white icon badge, high-contrast stats.
2. **Cinematic Sports Card (`.irsspl-card-dark`)**: Midnight slate gradient + subtle orange skating-track SVG curve, white typography.
3. **Clean White Card (`.irsspl-card-clean`)**: Pure white surface, `1px solid #E2E5E7`, `--shadow-card`, dark typography.
4. **Soft Highlight Card (`.irsspl-card-highlight`)**: Soft peach (`#FFF0E1`) or warm ivory (`#F3F0E8`) for notices, rules, and eligibility boxes.
5. **Premium Membership Card (`DigitalIdCardView`)**: Coated slate & orange branding with verified QR credentials.

## 5. Responsive & Accessibility Rules

- Validated across `360px`, `390px`, `768px`, `1024px`, `1440px`, and `1920px`.
- WCAG AA contrast across light, dark, and orange surfaces (`#FFFFFF` or `#101820` text as appropriate).
- Visible `:focus-visible` outlines (`2px solid #B73700`).
- `@media (prefers-reduced-motion: reduce)` disables transitions and transforms.
- Machine-readable statuses formatted to human-readable labels (e.g., `PENDING_PAYMENT` → `Pending Payment`).
