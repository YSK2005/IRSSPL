/**
 * Pure vector SVG recreation of the IRSSPL (Indian Rolling Speed Skating
 * Premier League) emblem and wordmark in Deep Burgundy and Warm Cream Beige.
 */
export default function IrssplLogoSvg({
  className = "top-logo-svg",
  variant = "light",
}) {
  const accent = "#F4510B";
  const secondary = variant === "dark" ? "#F3F0E8" : "#303B3B";
  return (
    <svg
      className={className}
      viewBox="0 0 420 132"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="IRSSPL Indian Rolling Speed Skating Premier League logo"
    >
      {/* Helmet / head swoop */}
      <path
        d="M 105 22 C 122 15, 140 20, 143 32 C 144 37, 140 42, 136 44 C 138 35, 130 27, 105 22 Z"
        fill="#F4510B"
      />

      {/* Trailing back leg swoop (warm cream beige) */}
      <path
        d="M 88 60 C 72 78, 48 92, 22 96 C 50 96, 78 86, 98 66 Z"
        fill="#303B3B"
      />

      {/* Forward arm swoop (warm cream beige) */}
      <path
        d="M 124 48 C 129 66, 148 70, 162 42 C 154 58, 138 60, 131 44 Z"
        fill="#303B3B"
      />

      {/* Skater torso & front stride loop (deep burgundy) */}
      <path
        d="M 128 38 C 110 22, 62 24, 62 44 C 62 60, 104 58, 128 98 C 120 66, 76 54, 76 44 C 76 34, 112 34, 122 44 C 116 49, 105 51, 96 49 C 110 56, 125 52, 128 38 Z"
        fill="#F4510B"
      />

      {/* 4 Inline wheels + alternating frame bars */}
      {/* Wheel 1: burgundy outer, cream core */}
      <circle cx="28" cy="112" r="13.5" fill="#F4510B" />
      <circle cx="28" cy="112" r="5" fill="#303B3B" />

      {/* Wheel 2: cream outer, burgundy core */}
      <circle cx="64" cy="112" r="13.5" fill="#303B3B" />
      <circle cx="64" cy="112" r="5" fill="#F4510B" />

      {/* Wheel 3: cream outer, burgundy core */}
      <circle cx="100" cy="112" r="13.5" fill="#303B3B" />
      <circle cx="100" cy="112" r="5" fill="#F4510B" />

      {/* Wheel 4: burgundy outer, cream core */}
      <circle cx="136" cy="112" r="13.5" fill="#F4510B" />
      <circle cx="136" cy="112" r="5" fill="#303B3B" />

      {/* Frame connecting bars */}
      <line x1="28" y1="112" x2="64" y2="112" stroke="#F4510B" strokeWidth="3.8" strokeLinecap="round" />
      <line x1="64" y1="112" x2="100" y2="112" stroke="#303B3B" strokeWidth="3.8" strokeLinecap="round" />
      <line x1="100" y1="112" x2="136" y2="112" stroke="#F4510B" strokeWidth="3.8" strokeLinecap="round" />

      {/* Bold italic IRSSPL wordmark */}
      <text
        x="176"
        y="76"
        fill={accent}
        fontFamily="'Manrope', 'Inter', Arial, sans-serif"
        fontWeight="900"
        fontStyle="italic"
        fontSize="56"
        letterSpacing="2"
      >
        IRSSPL
      </text>

      {/* Two-line league subtitle */}
      <text
        x="176"
        y="99"
        fill={secondary}
        fontFamily="'Inter', Arial, sans-serif"
        fontWeight="700"
        fontSize="13.5"
        letterSpacing="2.3"
      >
        INDIAN ROLLING SPEED
      </text>
      <text
        x="176"
        y="116"
        fill={secondary}
        fontFamily="'Inter', Arial, sans-serif"
        fontWeight="700"
        fontSize="13.5"
        letterSpacing="2.3"
      >
        SKATING PREMIER LEAGUE
      </text>
    </svg>
  );
}

