/**
 * Pure vector SVG recreation of the IRSSPL (Indian Roller Speed Skating
 * Premier League) emblem and horizontal lockup with light/dark surface variants.
 */
export default function IrssplLogoSvg({
  className = "top-logo-svg",
  variant = "light",
}) {
  const accent = "#F4510B";
  const secondary = variant === "dark" ? "#F3F0E8" : "#303B3B";
  const wheelCore = variant === "dark" ? "#FFFFFF" : "#F3F0E8";
  const hubDot = "#303B3B";

  return (
    <svg
      className={className}
      viewBox="0 0 540 132"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="IRSSPL Indian Roller Speed Skating Premier League logo"
    >
      {/* Helmet / head swoop */}
      <path
        d="M 102 18 C 122 10, 144 17, 148 31 C 149 38, 144 43, 139 46 C 141 35, 131 25, 102 18 Z"
        fill={accent}
      />

      {/* Skater torso & forward stride swoop */}
      <path
        d="M 134 36 C 114 18, 60 20, 60 43 C 60 61, 108 59, 134 99 C 125 66, 77 54, 77 43 C 77 32, 117 32, 127 43 C 121 49, 109 51, 99 49 C 114 57, 131 52, 134 36 Z"
        fill={accent}
      />

      {/* Trailing back leg swoop */}
      <path
        d="M 88 59 C 71 78, 46 93, 20 97 C 49 97, 79 86, 100 66 Z"
        fill={secondary}
      />

      {/* Inline frame bar */}
      <line
        x1="28"
        y1="110"
        x2="136"
        y2="110"
        stroke={accent}
        strokeWidth="5.5"
        strokeLinecap="round"
      />

      {/* 4 Inline wheels */}
      <circle cx="28" cy="110" r="13.5" fill={accent} />
      <circle cx="28" cy="110" r="5.5" fill={wheelCore} />
      <circle cx="28" cy="110" r="2.2" fill={hubDot} />

      <circle cx="64" cy="110" r="13.5" fill={accent} />
      <circle cx="64" cy="110" r="5.5" fill={wheelCore} />
      <circle cx="64" cy="110" r="2.2" fill={hubDot} />

      <circle cx="100" cy="110" r="13.5" fill={accent} />
      <circle cx="100" cy="110" r="5.5" fill={wheelCore} />
      <circle cx="100" cy="110" r="2.2" fill={hubDot} />

      <circle cx="136" cy="110" r="13.5" fill={accent} />
      <circle cx="136" cy="110" r="5.5" fill={wheelCore} />
      <circle cx="136" cy="110" r="2.2" fill={hubDot} />

      {/* Vertical divider line */}
      <line
        x1="170"
        y1="26"
        x2="170"
        y2="114"
        stroke={secondary}
        strokeWidth="3.5"
        strokeLinecap="round"
      />

      {/* Bold italic IRSSPL wordmark */}
      <text
        x="190"
        y="72"
        fill={accent}
        fontFamily="'Manrope', 'Inter', Arial, sans-serif"
        fontWeight="900"
        fontStyle="italic"
        fontSize="60"
        letterSpacing="3"
      >
        IRSSPL
      </text>

      {/* Single-line league subtitle */}
      <text
        x="192"
        y="94"
        fill={secondary}
        fontFamily="'Inter', Arial, sans-serif"
        fontWeight="700"
        fontSize="12.2"
        letterSpacing="1.15"
      >
        INDIAN ROLLER SPEED SKATING PREMIER LEAGUE
      </text>

      {/* Tapered Vibrant Orange speed swoosh underline */}
      <path
        d="M 190 113 C 238 103, 352 103, 514 106 C 364 111, 244 115, 190 113 Z"
        fill={accent}
      />
    </svg>
  );
}
