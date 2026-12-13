---
version: alpha
name: ESPN Light
description: A high-contrast sports news system with bold editorial headlines, compact navigation, and clean card-based information density.
colors:
  primary: "#3772df"
  secondary: "#ffffff"
  tertiary: "#111111"
  neutral: "#edeef0"
  surface: "#ffffff"
  on-surface: "#48494a"
  muted: "#e5e7eb"
  border: "#d9dadd"
  accent: "#3772df"
  error: "#d92d20"
typography:
  headline-display:
    fontFamily: "Barlow Condensed, Ignite Display Condensed, sans-serif"
    fontSize: "48px"
    fontWeight: 900
    lineHeight: 1
    letterSpacing: "-0.01em"
  headline-lg:
    fontFamily: "Barlow Condensed, Ignite Display Condensed, sans-serif"
    fontSize: "32px"
    fontWeight: 900
    lineHeight: 1.05
    letterSpacing: "-0.01em"
  headline-md:
    fontFamily: "Barlow Condensed, Ignite Display Condensed, sans-serif"
    fontSize: "27px"
    fontWeight: 700
    lineHeight: "28px"
    letterSpacing: "0px"
  headline-sm:
    fontFamily: "Plus Jakarta Sans, Benton Sans, sans-serif"
    fontSize: "23px"
    fontWeight: 700
    lineHeight: "28px"
    letterSpacing: "0px"
  body-lg:
    fontFamily: "Roboto, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: "24px"
    letterSpacing: "0px"
  body-md:
    fontFamily: "Roboto, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: "20px"
    letterSpacing: "0px"
  body-sm:
    fontFamily: "Roboto, sans-serif"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: "18px"
    letterSpacing: "0px"
  label-lg:
    fontFamily: "Plus Jakarta Sans, Benton Sans, sans-serif"
    fontSize: "16px"
    fontWeight: 600
    lineHeight: "20px"
    letterSpacing: "0px"
  label-md:
    fontFamily: "Plus Jakarta Sans, Benton Sans, sans-serif"
    fontSize: "10px"
    fontWeight: 600
    lineHeight: "12px"
    letterSpacing: "0.01em"
  label-sm:
    fontFamily: "Plus Jakarta Sans, Benton Sans, sans-serif"
    fontSize: "9px"
    fontWeight: 600
    lineHeight: "11px"
    letterSpacing: "0.02em"
  caption:
    fontFamily: "Roboto, sans-serif"
    fontSize: "11px"
    fontWeight: 400
    lineHeight: "14px"
    letterSpacing: "0px"
  overline:
    fontFamily: "Plus Jakarta Sans, Benton Sans, sans-serif"
    fontSize: "10px"
    fontWeight: 700
    lineHeight: "12px"
    letterSpacing: "0.04em"
rounded:
  none: 0px
  sm: 4px
  md: 8px
  lg: 12px
  xl: 18px
  full: 9999px
spacing:
  xs: 6px
  sm: 14px
  md: 24px
  lg: 36px
  xl: 156px
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.secondary}"
    typography: "{typography.label-md}"
    rounded: "{rounded.full}"
    padding: "0px 18px"
    height: "32px"
    width: "196px"
  button-secondary:
    backgroundColor: "transparent"
    textColor: "{colors.secondary}"
    typography: "{typography.label-md}"
    rounded: "{rounded.full}"
    padding: "0px 18px"
    height: "32px"
    width: "196px"
  button-tertiary:
    backgroundColor: "transparent"
    textColor: "{colors.on-surface}"
    typography: "{typography.label-md}"
    rounded: "{rounded.none}"
    padding: "0px"
  card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.on-surface}"
    rounded: "{rounded.md}"
    padding: "16px"
  card-muted:
    backgroundColor: "{colors.neutral}"
    textColor: "{colors.on-surface}"
    rounded: "{rounded.md}"
    padding: "16px"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.on-surface}"
    typography: "{typography.body-md}"
    rounded: "{rounded.full}"
    padding: "10px 14px"
  chip:
    backgroundColor: "{colors.neutral}"
    textColor: "{colors.on-surface}"
    typography: "{typography.label-sm}"
    rounded: "{rounded.full}"
    padding: "4px 10px"
  list-item:
    backgroundColor: "transparent"
    textColor: "{colors.on-surface}"
    typography: "{typography.body-sm}"
    padding: "10px 0px"
---

# IRSSPL Design System — ESPN Light (Portals & Public Sub-Pages)

> **Scope:** Applied to all IRSSPL portals (`/student`, `/coach`, `/admin`, `/superadmin`), auth/registration pages (`/login`, `/register/*`, `/recover`, `/spot-register`), and public sub-pages (`/about`, `/academies`, `/coaches`, `/events`, `/sponsors`, `/certificates`, `/rulebook`, `/membership`, `/policies`, `/contact`, `/support`, `/public/verify/*`).  
> **3D Landing Page (`/`):** Preserved exact same in layout, 3D scenes, and palette, enhanced with a compact ESPN Light live sports ticker & quick-hub bar.
