"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import gsap from "gsap";

// Continuous 3D Coverflow interpolation matching the mid-transition perspective frame
function coverflowTransform(d) {
  const abs = Math.abs(d);
  const sign = d < 0 ? -1 : 1;

  if (abs < 0.001) {
    return { tx: 0, tz: 100, ry: 0, scale: 1, brightness: 1, opacity: 1, z: 30 };
  }

  // Smooth piecewise curve: center -> dramatic mid-swing gap -> angled side wings
  const tx = sign * (abs <= 1 ? abs * 74 : 74 + Math.min(abs - 1, 1.5) * 44);
  const tz = abs <= 1 ? 100 - abs * 220 : -120 - Math.min(abs - 1, 1.5) * 120;
  const ry = -sign * (abs <= 1 ? Math.pow(abs, 0.85) * 46 : Math.min(58, 46 + (abs - 1) * 10));
  const scale = abs <= 1 ? 1 - abs * 0.18 : Math.max(0.62, 0.82 - (abs - 1) * 0.12);
  const brightness = abs <= 1 ? 1 - abs * 0.52 : Math.max(0.24, 0.48 - (abs - 1) * 0.18);
  const opacity = abs > 2.1 ? 0 : 1;
  const z = 30 - Math.round(abs * 10);

  return { tx, tz, ry, scale, brightness, opacity, z };
}

export default function AchievementsCoverflow({
  id = "achievements",
  heading = "Achievements",
  cards,
  sectionRef,
  progressSetterRef,
  scrollTriggerRef,
}) {
  const count = cards.length;
  const maxIndex = Math.max(0, count - 1);
  const [active, setActive] = useState(0);
  const slideRefs = useRef([]);
  const progressRef = useRef(0);
  const tweenRef = useRef(null);
  const touchStartX = useRef(null);
  const [isScrubbing, setIsScrubbing] = useState(false);

  const applyProgress = useCallback(
    (p) => {
      const clamped = Math.min(maxIndex, Math.max(0, p));
      progressRef.current = clamped;

      for (let i = 0; i < count; i++) {
        const el = slideRefs.current[i];
        if (!el) continue;
        const d = i - clamped;
        const t = coverflowTransform(d);
        el.style.transform = `translate3d(${t.tx.toFixed(2)}%, -50%, ${t.tz.toFixed(1)}px) rotateY(${t.ry.toFixed(2)}deg) scale(${t.scale.toFixed(4)})`;
        el.style.filter = `brightness(${t.brightness.toFixed(3)})`;
        el.style.opacity = t.opacity.toFixed(3);
        el.style.zIndex = String(t.z);
        el.style.pointerEvents = t.opacity < 0.1 ? "none" : "auto";
        el.classList.toggle("is-active", Math.abs(d) < 0.35);
      }

      const nextIdx = Math.round(clamped);
      setActive((prev) => (prev === nextIdx ? prev : nextIdx));
    },
    [count, maxIndex]
  );

  // Register callback for Landing.jsx so ALL pinned ScrollTriggers run in exact DOM order
  useEffect(() => {
    if (progressSetterRef) {
      progressSetterRef.current = (normalized) => {
        setIsScrubbing(true);
        applyProgress(normalized * maxIndex);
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
        duration: 0.65,
        ease: "power3.out",
        onUpdate: () => applyProgress(proxy.p),
      });
    },
    [applyProgress, maxIndex, scrollTriggerRef]
  );

  const activeCard = cards[active] ?? cards[0];

  return (
    <section
      ref={sectionRef}
      id={id}
      className="coverflow-section"
      data-scrub={isScrubbing ? "true" : "false"}
      aria-labelledby="achievements-heading"
    >
      <div className="coverflow-inner">
        {/* Top editorial bar */}
        <header className="coverflow-header">
          <h2 id="achievements-heading" className="coverflow-display-title">
            {heading.toUpperCase()}
          </h2>

          {activeCard && (
            <div className="coverflow-readout" aria-live="polite">
              <div className="coverflow-readout-top">
                <span className="coverflow-code">
                  IRSSPL-{String(active + 1).padStart(2, "0")}
                </span>
                <span className="coverflow-counter">
                  {String(active + 1).padStart(2, "0")} / {String(count).padStart(2, "0")}
                </span>
              </div>
              <h3 className="coverflow-active-title">{activeCard.title}</h3>
              <p className="coverflow-active-meta">
                {activeCard.badge ? `${activeCard.badge}. ` : ""}
                {activeCard.description}
              </p>
            </div>
          )}
        </header>

        {/* Continuous Scroll-Driven 3D Perspective Coverflow Stage */}
        <div
          className="coverflow-viewport"
          tabIndex={0}
          role="region"
          aria-roledescription="carousel"
          aria-label="IRSSPL Achievements Gallery"
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") {
              e.preventDefault();
              goTo(active + 1);
            } else if (e.key === "ArrowLeft") {
              e.preventDefault();
              goTo(active - 1);
            }
          }}
          onTouchStart={(e) => {
            touchStartX.current = e.touches[0]?.clientX ?? null;
          }}
          onTouchEnd={(e) => {
            if (touchStartX.current === null) return;
            const dx = (e.changedTouches[0]?.clientX ?? touchStartX.current) - touchStartX.current;
            touchStartX.current = null;
            if (dx < -40) goTo(active + 1);
            if (dx > 40) goTo(active - 1);
          }}
        >
          <div className="coverflow-stage">
            {cards.map((card, index) => {
              const isActive = index === active;
              return (
                <article
                  key={card.id}
                  id={card.id}
                  ref={(el) => {
                    slideRefs.current[index] = el;
                  }}
                  className={`coverflow-slide ${isActive ? "is-active" : ""}`}
                  onClick={() => {
                    if (!isActive) goTo(index);
                  }}
                >
                  <img
                    src={card.imageSrc}
                    alt={card.imageAlt}
                    className="coverflow-slide-img"
                    loading="lazy"
                    decoding="async"
                  />
                  {!isActive && (
                    <button
                      type="button"
                      className="coverflow-slide-hit"
                      aria-label={`Focus achievement ${index + 1}: ${card.title}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        goTo(index);
                      }}
                    />
                  )}
                </article>
              );
            })}
          </div>
          <div className="coverflow-edge-fade coverflow-edge-left" aria-hidden="true" />
          <div className="coverflow-edge-fade coverflow-edge-right" aria-hidden="true" />
        </div>

        {/* Bottom Hairline Index Strip */}
        <div
          className="coverflow-index-strip"
          role="tablist"
          aria-label="Select achievement"
          style={{ "--cf-cols": count }}
        >
          {cards.map((card, index) => {
            const isActive = index === active;
            return (
              <button
                key={card.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                className={`coverflow-index-item ${isActive ? "is-active" : ""}`}
                onClick={() => goTo(index)}
              >
                <span className="coverflow-index-line">
                  <span className="coverflow-index-num">{String(index).padStart(2, "0")}</span>
                  <span className="coverflow-index-label">{card.title.toUpperCase()}</span>
                </span>
                <span className="coverflow-index-sub">
                  {(card.badge || "IRSSPL").toUpperCase()}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
