"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ArrowLeft, ArrowRight } from "lucide-react";
import ShowcaseVisual from "./ShowcaseVisual";

// Piecewise smooth curve for cascading depth positions matching the reference card deck
function deckTransform(d) {
  if (d < 0) {
    const k = -d;
    return {
      x: -k * 64,
      y: 0,
      scale: 1 + Math.min(0.08, k * 0.05),
      rotY: Math.min(8, k * 6),
      blur: Math.min(6, k * 5),
      opacity: Math.max(0, 1 - k * 1.35),
      z: 50 - Math.round(k * 5),
      captionOpacity: Math.max(0, 1 - k * 2.2),
    };
  }

  // Right-receding stack: crisp active card at d=0, progressive shrink + rightward cascade + DoF blur
  const anchors = [
    { d: 0, x: 0, y: 0, scale: 1.0, rotY: 0, blur: 0, opacity: 1.0, captionOpacity: 1.0 },
    { d: 1, x: 62, y: 0, scale: 0.84, rotY: -4, blur: 1.8, opacity: 0.96, captionOpacity: 0.55 },
    { d: 2, x: 112, y: 0, scale: 0.70, rotY: -7, blur: 3.8, opacity: 0.85, captionOpacity: 0.0 },
    { d: 3, x: 150, y: 0, scale: 0.56, rotY: -9, blur: 6.4, opacity: 0.65, captionOpacity: 0.0 },
    { d: 4, x: 176, y: 0, scale: 0.45, rotY: -10, blur: 8.0, opacity: 0.0, captionOpacity: 0.0 },
  ];

  const clamped = Math.min(d, anchors.length - 1);
  const i = Math.min(Math.floor(clamped), anchors.length - 2);
  const t = clamped - i;
  const a = anchors[i];
  const b = anchors[i + 1];
  const lerp = (u, v) => u + (v - u) * t;

  return {
    x: lerp(a.x, b.x),
    y: lerp(a.y, b.y),
    scale: lerp(a.scale, b.scale),
    rotY: lerp(a.rotY, b.rotY),
    blur: lerp(a.blur, b.blur),
    opacity: lerp(a.opacity, b.opacity),
    z: 40 - Math.round(d * 10),
    captionOpacity: lerp(a.captionOpacity, b.captionOpacity),
  };
}

export default function ShowcaseDepthDeck({
  sectionRef,
  progressSetterRef,
  scrollTriggerRef,
  eyebrow,
  items,
}) {
  const cardRefs = useRef([]);
  const captionRefs = useRef([]);
  const progressRef = useRef(0);
  const tweenRef = useRef(null);
  const touchStartX = useRef(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const count = items.length;
  const maxIndex = Math.max(0, count - 1);

  const applyProgress = useCallback(
    (p) => {
      const clamped = Math.min(maxIndex, Math.max(0, p));
      progressRef.current = clamped;
      for (let i = 0; i < count; i++) {
        const cardEl = cardRefs.current[i];
        const capEl = captionRefs.current[i];
        if (!cardEl) continue;
        const d = i - clamped;
        const t = deckTransform(d);
        cardEl.style.transform = `translate3d(${t.x.toFixed(2)}%, ${t.y.toFixed(2)}%, 0) perspective(1100px) rotateY(${t.rotY.toFixed(2)}deg) scale(${t.scale.toFixed(4)})`;
        cardEl.style.filter = t.blur > 0.05 ? `blur(${t.blur.toFixed(2)}px)` : "none";
        cardEl.style.opacity = t.opacity.toFixed(3);
        cardEl.style.zIndex = String(t.z);
        cardEl.style.pointerEvents = t.opacity < 0.08 ? "none" : "auto";
        cardEl.dataset.active = Math.abs(d) < 0.35 ? "true" : "false";
        if (capEl) {
          capEl.style.opacity = t.captionOpacity.toFixed(3);
        }
      }
      const nextIdx = Math.round(clamped);
      setActiveIndex((prev) => (prev === nextIdx ? prev : nextIdx));
    },
    [count, maxIndex]
  );

  // Register callback for parent Landing.jsx so ALL pinned ScrollTriggers run in exact DOM order (#hero -> #showcase -> #craft)
  useEffect(() => {
    if (progressSetterRef) {
      progressSetterRef.current = (normalizedProgress) => {
        applyProgress(normalizedProgress * maxIndex);
      };
    }
    applyProgress(0);
    return () => {
      tweenRef.current?.kill();
      if (progressSetterRef) progressSetterRef.current = null;
    };
  }, [applyProgress, maxIndex, progressSetterRef]);

  const goTo = useCallback(
    (targetIdx) => {
      const next = Math.min(maxIndex, Math.max(0, targetIdx));
      const st = scrollTriggerRef?.current;
      if (st) {
        const y = st.start + (st.end - st.start) * (next / Math.max(1, maxIndex));
        window.scrollTo({ top: y, behavior: "smooth" });
        return;
      }
      tweenRef.current?.kill();
      const proxy = { p: progressRef.current };
      tweenRef.current = gsap.to(proxy, {
        p: next,
        duration: 0.55,
        ease: "power3.out",
        onUpdate: () => applyProgress(proxy.p),
      });
    },
    [applyProgress, maxIndex, scrollTriggerRef]
  );

  return (
    <section
      id="showcase"
      className="showcase-section showcase-deck-section"
      ref={sectionRef}
      aria-labelledby="showcase-heading"
    >
      {/* Two thin orange skating-track-inspired curves in the upper-right corner */}
      <svg
        className="showcase-track-lines"
        viewBox="0 0 900 540"
        fill="none"
        preserveAspectRatio="xMaxYMin slice"
        aria-hidden="true"
      >
        <path
          d="M 410 -40 C 310 110 220 270 155 470"
          stroke="var(--brand-orange)"
          strokeWidth="1.25"
          opacity="0.72"
        />
        <path
          d="M 452 -40 C 350 118 260 278 195 470"
          stroke="var(--brand-orange)"
          strokeWidth="1"
          opacity="0.48"
        />
        <path
          d="M 940 165 C 740 245 550 325 360 440"
          stroke="var(--brand-orange)"
          strokeWidth="1.2"
          opacity="0.62"
        />
        <path
          d="M 940 205 C 750 282 560 362 380 475"
          stroke="var(--brand-orange)"
          strokeWidth="1"
          opacity="0.4"
        />
      </svg>

      <div className="showcase-header">
        <div className="showcase-title-block">
          <span className="section-eyebrow">{eyebrow}</span>
          <div className="showcase-heading-row">
            <h2 id="showcase-heading" className="showcase-heading">
              Skating in <span className="showcase-heading-accent">motion.</span>
            </h2>

            <div className="showcase-header-right">
              <span className="showcase-counter">
                <span className="showcase-counter-num">
                  {String(activeIndex + 1).padStart(2, "0")}
                </span>
                {" / "}
                {String(count).padStart(2, "0")} SESSIONS
              </span>
              <div className="deck-nav-controls" aria-label="Navigate sessions">
                <button
                  type="button"
                  className="deck-nav-btn deck-nav-prev"
                  onClick={() => goTo(activeIndex - 1)}
                  disabled={activeIndex === 0}
                  aria-label="Previous session"
                >
                  <ArrowLeft size={16} />
                </button>
                <button
                  type="button"
                  className="deck-nav-btn deck-nav-next"
                  onClick={() => goTo(activeIndex + 1)}
                  disabled={activeIndex === maxIndex}
                  aria-label="Next session"
                >
                  <ArrowRight size={16} />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 3D Cascading Depth-Stack Carousel */}
      <div
        className="showcase-deck-viewport"
        tabIndex={0}
        role="region"
        aria-roledescription="carousel"
        aria-label="Skating sessions deck"
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") {
            e.preventDefault();
            goTo(activeIndex + 1);
          } else if (e.key === "ArrowLeft") {
            e.preventDefault();
            goTo(activeIndex - 1);
          }
        }}
        onTouchStart={(e) => {
          touchStartX.current = e.touches[0]?.clientX ?? null;
        }}
        onTouchEnd={(e) => {
          if (touchStartX.current === null) return;
          const dx = (e.changedTouches[0]?.clientX ?? touchStartX.current) - touchStartX.current;
          touchStartX.current = null;
          if (dx < -45) goTo(activeIndex + 1);
          if (dx > 45) goTo(activeIndex - 1);
        }}
      >
        <div className="showcase-deck-stage">
          {items.map((item, index) => {
            const isFront = index === activeIndex;
            return (
              <article
                key={item.id}
                id={item.id}
                ref={(el) => {
                  cardRefs.current[index] = el;
                }}
                className="deck-card"
                data-active={isFront ? "true" : "false"}
                aria-hidden={!isFront && index < activeIndex}
                onClick={() => {
                  if (!isFront) goTo(index);
                }}
              >
                <div className="deck-card-media">
                  <ShowcaseVisual
                    type={item.visualType}
                    metric={item.metric}
                    title={item.title}
                    videoSrc={item.videoSrc}
                    videoPosition={item.videoPosition}
                    cropLetterbox={item.cropLetterbox}
                  />
                  {!isFront && (
                    <button
                      type="button"
                      className="deck-card-select-overlay"
                      aria-label={`View session ${index + 1}: ${item.title}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        goTo(index);
                      }}
                    />
                  )}
                </div>

                {/* Minimal editorial caption below the card matching the reference */}
                <div
                  className="deck-card-caption"
                  ref={(el) => {
                    captionRefs.current[index] = el;
                  }}
                >
                  <div className="deck-card-title-row">
                    <span className="deck-card-num" aria-hidden="true">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <h3 className="deck-card-title">{item.title}</h3>
                  </div>
                  <p className="deck-card-desc">{item.caption}</p>
                </div>
              </article>
            );
          })}
        </div>
      </div>

      {/* Thin orange progress indicator rail with clean spacing below active caption */}
      <div className="deck-dots-row" role="tablist" aria-label="Select session">
        {items.map((item, idx) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={idx === activeIndex}
            aria-label={`Go to session ${idx + 1}: ${item.title}`}
            className={`deck-dot ${idx === activeIndex ? "active" : ""}`}
            onClick={() => goTo(idx)}
          />
        ))}
      </div>
    </section>
  );
}
