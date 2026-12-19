"use client";

import { useEffect, useRef, useState } from "react";

const W = 1344;
const H = 756;

export default function CtaTrackScene({ containerRef }) {
  const moonGroupRef = useRef(null);
  const moonHaloRef = useRef(null);
  const [preserveAspect, setPreserveAspect] = useState("xMidYMid slice");

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 680px)");
    const syncAspect = () => setPreserveAspect(mq.matches ? "xMaxYMid slice" : "xMidYMid slice");
    syncAspect();
    mq.addEventListener("change", syncAspect);
    return () => mq.removeEventListener("change", syncAspect);
  }, []);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const renderMoon = (elapsedMs, scrollRatio = 0.5) => {
      if (!moonGroupRef.current) return;
      const moonPhase = (elapsedMs / 1000) * 0.34;
      const arcX = reduced ? 0 : Math.sin(moonPhase) * 68;
      const arcY = reduced ? 0 : -Math.cos(moonPhase) * 22;
      const scrollShiftY = reduced ? 0 : (0.5 - scrollRatio) * 90;
      const scrollShiftX = reduced ? 0 : (scrollRatio - 0.5) * 42;
      const mx = 1000 + arcX + scrollShiftX;
      const my = 148 + arcY + scrollShiftY;
      const mRot = reduced ? 0 : Math.sin(moonPhase * 0.7) * 8;
      const mScale = reduced ? 1 : 0.96 + Math.sin(moonPhase) * 0.06;

      moonGroupRef.current.setAttribute(
        "transform",
        `translate(${mx.toFixed(1)}, ${my.toFixed(1)}) rotate(${mRot.toFixed(2)}) scale(${mScale.toFixed(3)})`
      );
      if (moonHaloRef.current) {
        moonHaloRef.current.setAttribute("cx", mx.toFixed(1));
        moonHaloRef.current.setAttribute("cy", my.toFixed(1));
        moonHaloRef.current.setAttribute(
          "opacity",
          (reduced ? 0.5 : 0.44 + Math.sin(moonPhase * 1.4) * 0.16).toFixed(3)
        );
      }
    };

    if (reduced) {
      renderMoon(0, 0.5);
      return undefined;
    }

    let rafId = 0;
    let visible = true;
    const t0 = performance.now();

    const getScrollRatio = () => {
      const el = containerRef?.current;
      if (!el) return 0.5;
      const rect = el.getBoundingClientRect();
      const total = window.innerHeight + rect.height;
      return Math.min(1, Math.max(0, (window.innerHeight - rect.top) / total));
    };

    const tick = (now) => {
      if (visible) {
        renderMoon(now - t0, getScrollRatio());
      }
      rafId = requestAnimationFrame(tick);
    };

    let io;
    if (containerRef?.current && typeof IntersectionObserver !== "undefined") {
      io = new IntersectionObserver(
        (entries) => {
          visible = entries.some((entry) => entry.isIntersecting);
        },
        { threshold: 0 }
      );
      io.observe(containerRef.current);
    }

    renderMoon(0, getScrollRatio());
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      io?.disconnect();
    };
  }, [containerRef]);

  return (
    <svg
      className="ending-scene-svg"
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio={preserveAspect}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="endingMoonGlowGrad" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFEBD5" stopOpacity="0.58" />
          <stop offset="42%" stopColor="#F4BC91" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#E66B35" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Layer 1: Empty panoramic watercolour sky, mountains & curved racing track */}
      <image href="/images/cta-track-bg.webp" x="0" y="0" width={W} height={H} />

      {/* Layer 2: Independent moving glowing full moon */}
      <circle
        ref={moonHaloRef}
        cx="1000"
        cy="148"
        r="210"
        fill="url(#endingMoonGlowGrad)"
        style={{ mixBlendMode: "screen" }}
      />
      <g ref={moonGroupRef} transform="translate(1000, 148)" style={{ mixBlendMode: "screen" }}>
        <image href="/images/cta-moon.webp" x="-165" y="-165" width="330" height="330" />
      </g>
    </svg>
  );
}
