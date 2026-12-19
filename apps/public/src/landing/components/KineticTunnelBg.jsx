"use client";

import { useEffect, useRef } from "react";

/**
 * Full-bleed 3D perspective kinetic-typography tunnel converging toward a
 * central IRSSPL vanishing point, with subtle cursor parallax and sweeping
 * skating-track ribbons matching the retro-sporty terracotta / espresso / cream palette.
 */
export default function KineticTunnelBg() {
  const wrapRef = useRef(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return undefined;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return undefined;

    let rafId = 0;
    let targetX = 0;
    let targetY = 0;
    let currentX = 0;
    let currentY = 0;

    const onMove = (e) => {
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      targetX = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      targetY = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
      if (!rafId) rafId = requestAnimationFrame(tick);
    };

    const tick = () => {
      currentX += (targetX - currentX) * 0.08;
      currentY += (targetY - currentY) * 0.08;
      el.style.setProperty("--tunnel-px", `${(currentX * 14).toFixed(2)}px`);
      el.style.setProperty("--tunnel-py", `${(currentY * 10).toFixed(2)}px`);
      if (Math.abs(targetX - currentX) > 0.004 || Math.abs(targetY - currentY) > 0.004) {
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = 0;
      }
    };

    window.addEventListener("mousemove", onMove, { passive: true });
    return () => {
      window.removeEventListener("mousemove", onMove);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div
      ref={wrapRef}
      aria-hidden="true"
      className="kinetic-tunnel-bg"
      style={{
        position: "absolute",
        inset: 0,
        overflow: "hidden",
        pointerEvents: "none",
        zIndex: 0,
        backgroundColor: "#2E1509",
      }}
    >
      <svg
        viewBox="0 0 1440 820"
        preserveAspectRatio="xMidYMid slice"
        style={{
          position: "absolute",
          inset: "-3%",
          width: "106%",
          height: "106%",
          transform: "translate3d(var(--tunnel-px, 0px), var(--tunnel-py, 0px), 0)",
          transition: "transform 120ms linear",
        }}
      >
        <defs>
          <pattern id="tunnel-arch-grid" width="72" height="72" patternUnits="userSpaceOnUse">
            <path
              d="M 72 0 L 0 0 0 72"
              fill="none"
              stroke="rgba(247, 239, 230, 0.08)"
              strokeWidth="1"
            />
          </pattern>
        </defs>

        {/* Base Deep Espresso left readability wall */}
        <rect x="0" y="0" width="1440" height="820" fill="#2E1509" />

        {/* Outer right terracotta frame */}
        <rect x="1160" y="0" width="280" height="820" fill="#D95D24" />

        {/* Outer left lower terracotta corner */}
        <polygon points="0,680 300,680 230,820 0,820" fill="#D95D24" />

        {/* Converging Top Ceiling Plane (alternating Terracotta & Warm Cream) */}
        <polygon points="240,0 720,0 720,165 480,165" fill="#D95D24" />
        <polygon points="720,0 1200,0 960,165 720,165" fill="#F7EFE6" />
        <polygon points="480,165 720,165 720,255 585,255" fill="#F7EFE6" />
        <polygon points="720,165 960,165 855,255 720,255" fill="#D95D24" />
        <polygon points="585,255 720,255 720,310 625,310" fill="#D95D24" />
        <polygon points="720,255 855,255 815,310 720,310" fill="#F7EFE6" />

        {/* Converging Bottom Floor Plane (alternating Warm Cream & Terracotta) */}
        <polygon points="480,625 720,625 720,820 240,820" fill="#F7EFE6" />
        <polygon points="720,625 960,625 1200,820 720,820" fill="#D95D24" />
        <polygon points="585,540 720,540 720,625 480,625" fill="#D95D24" />
        <polygon points="720,540 855,540 960,625 720,625" fill="#F7EFE6" />
        <polygon points="625,485 720,485 720,540 585,540" fill="#F7EFE6" />
        <polygon points="720,485 815,485 855,540 720,540" fill="#D95D24" />

        {/* Converging Left Inner Wall ("where") */}
        <polygon points="480,165 585,255 585,540 480,625" fill="#D95D24" />
        <polygon points="585,255 625,310 625,485 585,540" fill="#2E1509" />
        {/* Outer left espresso wedge behind text */}
        <polygon points="0,0 240,0 480,165 480,625 240,820 0,820" fill="#2E1509" />
        {/* Diagonal orange accent line separating text wall and tunnel */}
        <polygon points="240,0 264,0 492,165 480,165" fill="#D95D24" />
        <polygon points="480,625 492,625 264,820 240,820" fill="#D95D24" />

        {/* Converging Right Inner Wall ("start") */}
        <polygon points="855,255 960,165 960,625 855,540" fill="#D95D24" />
        <polygon points="815,310 855,255 855,540 815,485" fill="#2E1509" />
        <polygon points="960,165 1200,0 1200,820 960,625" fill="#2E1509" />

        {/* Center Vanishing Point Square ("IRSSPL") */}
        <rect x="625" y="310" width="190" height="175" fill="#D95D24" stroke="#2E1509" strokeWidth="2" />
        <text
          x="720"
          y="409"
          textAnchor="middle"
          fill="#F7EFE6"
          fontFamily="'Manrope', 'Inter', sans-serif"
          fontWeight="800"
          fontSize="38"
          letterSpacing="2"
        >
          IRSSPL
        </text>

        {/* Kinetic Typography: Top plane "ideas" repeating into depth */}
        <text
          x="720"
          y="138"
          textAnchor="middle"
          fill="#2E1509"
          fontFamily="'Inter', 'Archivo Black', sans-serif"
          fontWeight="800"
          fontStyle="italic"
          fontSize="118"
          letterSpacing="12"
          transform="translate(0, 0) scale(1, 0.72) translate(0, 52)"
        >
          ideas
        </text>
        <text
          x="720"
          y="236"
          textAnchor="middle"
          fill="#F7EFE6"
          fontFamily="'Inter', 'Archivo Black', sans-serif"
          fontWeight="800"
          fontStyle="italic"
          fontSize="58"
          letterSpacing="8"
        >
          ideas
        </text>
        <text
          x="720"
          y="293"
          textAnchor="middle"
          fill="#2E1509"
          fontFamily="'Inter', 'Archivo Black', sans-serif"
          fontWeight="800"
          fontStyle="italic"
          fontSize="28"
          letterSpacing="4"
        >
          ideas
        </text>

        {/* Kinetic Typography: Bottom plane "moving" repeating into depth */}
        <text
          x="720"
          y="524"
          textAnchor="middle"
          fill="#2E1509"
          fontFamily="'Inter', 'Archivo Black', sans-serif"
          fontWeight="800"
          fontStyle="italic"
          fontSize="26"
          letterSpacing="4"
        >
          moving
        </text>
        <text
          x="720"
          y="596"
          textAnchor="middle"
          fill="#F7EFE6"
          fontFamily="'Inter', 'Archivo Black', sans-serif"
          fontWeight="800"
          fontStyle="italic"
          fontSize="52"
          letterSpacing="6"
        >
          moving
        </text>
        <text
          x="720"
          y="742"
          textAnchor="middle"
          fill="#2E1509"
          fontFamily="'Inter', 'Archivo Black', sans-serif"
          fontWeight="800"
          fontStyle="italic"
          fontSize="112"
          letterSpacing="10"
          transform="translate(0, 120) scale(1, 0.84)"
        >
          moving
        </text>

        {/* Kinetic Typography: Left wall "where" */}
        <text
          x="532"
          y="406"
          textAnchor="middle"
          fill="#2E1509"
          fontFamily="'Barlow Condensed', 'Inter', sans-serif"
          fontWeight="900"
          fontSize="68"
          transform="translate(532,406) scale(0.55,1.5) translate(-532,-406)"
        >
          where
        </text>

        {/* Kinetic Typography: Right wall "start" */}
        <text
          x="906"
          y="406"
          textAnchor="middle"
          fill="#F7EFE6"
          fontFamily="'Barlow Condensed', 'Inter', sans-serif"
          fontWeight="900"
          fontSize="66"
          transform="translate(906,406) scale(0.52,1.5) translate(-906,-406)"
        >
          start
        </text>

        {/* Crisp tunnel wireframe outlines */}
        <g stroke="#2E1509" strokeWidth="1.5" fill="none" opacity="0.65">
          <rect x="480" y="165" width="480" height="460" />
          <rect x="585" y="255" width="270" height="285" />
          <line x1="240" y1="0" x2="625" y2="310" />
          <line x1="1200" y1="0" x2="815" y2="310" />
          <line x1="240" y1="820" x2="625" y2="485" />
          <line x1="1200" y1="820" x2="815" y2="485" />
        </g>

        {/* Sweeping skating-track organic ribbons on far left edge */}
        <path
          d="M -20 510 Q 150 660 325 600 L 345 628 Q 160 725 -20 620 Z"
          fill="#F2B89B"
          opacity="0.95"
        />
        <path
          d="M -20 490 Q 145 635 300 592 L 325 600 Q 150 660 -20 510 Z"
          fill="#F7EFE6"
          opacity="0.88"
        />

        {/* Sweeping skating-track organic ribbon on far right edge */}
        <path
          d="M 1160 220 Q 1330 225 1460 315 L 1460 560 Q 1320 610 1160 605 Z"
          fill="#F7EFE6"
          opacity="0.94"
        />
        <path
          d="M 1160 155 Q 1340 165 1460 265 L 1460 315 Q 1330 225 1160 220 Z"
          fill="#2E1509"
          opacity="0.95"
        />
        <path
          d="M 1160 605 Q 1320 610 1460 560 L 1460 460 Q 1325 560 1160 590 Z"
          fill="#2E1509"
          opacity="0.92"
        />

        {/* Subtle 1px architectural grid overlay */}
        <rect x="0" y="0" width="1440" height="820" fill="url(#tunnel-arch-grid)" />
      </svg>
    </div>
  );
}
