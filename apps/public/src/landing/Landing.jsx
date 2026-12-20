"use client";

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ArrowRight, ArrowUpRight, ChevronDown, Sun } from "lucide-react";
import { siteConfig } from "./config/siteConfig";
import ShowcaseDepthDeck from "./components/ShowcaseDepthDeck";
import AchievementsCoverflow from "./components/AchievementsCoverflow";
import IrssplLogoSvg from "./components/IrssplLogoSvg";
import KineticTunnelBg from "./components/KineticTunnelBg";
import CtaTrackScene from "./components/CtaTrackScene";

gsap.registerPlugin(ScrollTrigger);

export default function Landing({ Link, HeroSkate3D, CraftCube3D }) {
  const scrollProgressRef = useRef(0);
  const craftProgressRef = useRef(0);
  const craftRef = useRef(null);
  const showcaseRef = useRef(null);
  const showcaseProgressSetterRef = useRef(null);
  const showcaseScrollTriggerRef = useRef(null);
  const achievementsRef = useRef(null);
  const achievementsProgressSetterRef = useRef(null);
  const achievementsScrollTriggerRef = useRef(null);
  const endingRef = useRef(null);
  const mobileMenuButtonRef = useRef(null);

  const [menuOpen, setMenuOpen] = useState(false);
  const [assembled, setAssembled] = useState(false);
  const [logoDrawing, setLogoDrawing] = useState(false);
  const [craftStep, setCraftStep] = useState(0);
  const [craftDone, setCraftDone] = useState(false);
  const [darkNav, setDarkNav] = useState(false);

  // GSAP ScrollTrigger choreography (forward + reverse scroll)
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const mm = gsap.matchMedia();

    const ctx = gsap.context(() => {
      mm.add("(min-height: 540px)", () => {
      const updateHero = (self) => {
        const p = reduced ? 1 : self.progress;
        scrollProgressRef.current = p;
        setAssembled(p >= 0.985);
        setLogoDrawing(!reduced && p > 0.05 && p < 0.68);
      };
      ScrollTrigger.create({
        id: "skate-assembly",
        refreshPriority: 4,
        trigger: "#hero",
        start: "top top",
        end: () => `+=${window.innerHeight * (window.innerWidth <= 720 ? 1.6 : 2.6)}`,
        pin: reduced ? false : ".hero-section",
        anticipatePin: 1,
        invalidateOnRefresh: true,
        scrub: true,
        onUpdate: updateHero,
        onRefresh: updateHero,
      });
      });
      // A pinned scene taller than a landscape phone traps controls below the screen.
      mm.add("(max-height: 539px)", () => {
        scrollProgressRef.current = 1;
        setAssembled(true);
        setLogoDrawing(false);
      });

      if (reduced) {
        setAssembled(true);
        craftProgressRef.current = 1;
        setCraftStep(3);
        setCraftDone(true);
        return;
      }

      const updateCraftProgress = (p) => {
        craftProgressRef.current = p;
        const idx = Math.min(3, Math.floor(p * 3.99));
        setCraftStep(idx);
        setCraftDone(p > 0.88);
      };

      mm.add("(min-width: 1025px) and (min-height: 760px) and (prefers-reduced-motion: no-preference)", () => {
        const maxShowcaseIdx = Math.max(1, siteConfig.showcase.items.length - 1);
        if (showcaseRef.current) {
          showcaseScrollTriggerRef.current = ScrollTrigger.create({
            id: "showcase-depth",
            refreshPriority: 3,
            trigger: showcaseRef.current,
            start: "top top",
            end: () => `+=${Math.round(window.innerHeight * 0.72 * maxShowcaseIdx)}`,
            pin: true,
            anticipatePin: 1,
            invalidateOnRefresh: true,
            scrub: 0.45,
            onToggle: (self) => setDarkNav(self.isActive),
            onUpdate: (self) => showcaseProgressSetterRef.current?.(self.progress),
          });
        }

        const maxAchIdx = Math.max(1, siteConfig.services.cards.length - 1);
        if (achievementsRef.current) {
          achievementsScrollTriggerRef.current = ScrollTrigger.create({
            id: "achievements-coverflow",
            refreshPriority: 1,
            trigger: achievementsRef.current,
            start: "top top",
            end: () => `+=${Math.round(window.innerHeight * 0.8 * maxAchIdx)}`,
            pin: true,
            anticipatePin: 1,
            invalidateOnRefresh: true,
            scrub: 0.5,
            onUpdate: (self) => achievementsProgressSetterRef.current?.(self.progress),
          });
        }

        return () => {
          showcaseScrollTriggerRef.current = null;
          achievementsScrollTriggerRef.current = null;
        };
      });

      mm.add("(min-width: 1025px) and (min-height: 700px) and (prefers-reduced-motion: no-preference)", () => {
        if (craftRef.current) {
          ScrollTrigger.create({
            id: "craft-cube",
            refreshPriority: 2,
            trigger: craftRef.current,
            start: "top top",
            end: () => `+=${window.innerHeight * 1.45}`,
            pin: true,
            anticipatePin: 1,
            invalidateOnRefresh: true,
            scrub: 0.35,
            onUpdate: (self) => updateCraftProgress(self.progress),
          });
        }
      });

      mm.add("(max-width: 1024px), (max-height: 699px)", () => {
        if (craftRef.current) {
          ScrollTrigger.create({
            trigger: craftRef.current,
            start: "top 80%",
            end: "bottom 35%",
            scrub: true,
            onUpdate: (self) => updateCraftProgress(self.progress),
          });
        }
      });

      gsap.from(".work-card", {
        y: 30,
        opacity: 0,
        duration: 0.6,
        stagger: 0.12,
        ease: "power2.out",
        scrollTrigger: {
          trigger: "#work-together",
          start: "top 80%",
          toggleActions: "play none none reverse",
        },
      });

      // Staggered entrance for the "Ready when you are." copy (scene animation lives in CtaTrackScene)
      if (!reduced) {
        gsap.from(".ending-content > *", {
          y: 22,
          opacity: 0,
          duration: 0.7,
          stagger: 0.08,
          ease: "power2.out",
          scrollTrigger: {
            trigger: "#ending",
            start: "top 78%",
            toggleActions: "play none none reverse",
          },
        });
      }
    });

    // Child effects register the showcase before this parent registers the hero.
    // Measure in page order so every downstream start includes upstream pin space.
    let disposed = false;
    const onLoad = () => {
      if (disposed) return;
      ScrollTrigger.sort();
      ScrollTrigger.refresh();
    };
    const refreshFrame = requestAnimationFrame(onLoad);
    document.fonts?.ready.then(onLoad);
    window.addEventListener("load", onLoad);
    // Lazy-loaded canvases and responsive copy can change section heights later.
    let contentRefreshFrame;
    const contentObserver = new ResizeObserver(() => {
      cancelAnimationFrame(contentRefreshFrame);
      contentRefreshFrame = requestAnimationFrame(onLoad);
    });
    document.querySelectorAll(".craft-inner, .showcase-header, .showcase-deck-viewport")
      .forEach(element => contentObserver.observe(element));

    return () => {
      disposed = true;
      cancelAnimationFrame(refreshFrame);
      cancelAnimationFrame(contentRefreshFrame);
      contentObserver.disconnect();
      window.removeEventListener("load", onLoad);
      ctx.revert();
      mm.revert();
    };
  }, []);

  return (
    <>
      {/* Pill-Shaped Floating Navigation */}
      <header className="pill-nav-wrap" data-nav-theme={darkNav ? "dark" : undefined}>
        <a
          href="#hero"
          className="top-logo-link"
          aria-label="IRSSPL — Indian Roller Speed Skating Premier League"
        >
          <IrssplLogoSvg variant="dark" />
        </a>

        <nav
          className="pill-nav"
          aria-label={siteConfig.nav.ariaLabel}
          onKeyDown={(event) => {
            if (event.key === "Escape" && menuOpen) {
              setMenuOpen(false);
              mobileMenuButtonRef.current?.focus();
            }
          }}
        >
          <a href="#hero" className="pill-brand">
            <span>{siteConfig.brand.name}</span>
          </a>

          <ul id="landing-navigation-links" className={`pill-links ${menuOpen ? "open" : ""}`}>
            {siteConfig.nav.links.map((item) => (
              <li key={item.id}>
                {item.href.startsWith("/") ? (
                  <Link href={item.href} onClick={() => setMenuOpen(false)}>
                    {item.label}
                  </Link>
                ) : (
                  <a href={item.href} onClick={() => setMenuOpen(false)}>
                    {item.label}
                  </a>
                )}
              </li>
            ))}
            <li className="mobile-login-link">
              <Link href={siteConfig.nav.floatingCta.href} onClick={() => setMenuOpen(false)}>
                Member Login
              </Link>
            </li>
          </ul>

          <button
            type="button"
            className="mobile-menu-btn"
            ref={mobileMenuButtonRef}
            aria-expanded={menuOpen}
            aria-controls="landing-navigation-links"
            onClick={() => setMenuOpen((prev) => !prev)}
          >
            {menuOpen ? "Close" : "Menu"}
          </button>
        </nav>

        <Link href={siteConfig.nav.floatingCta.href} className="floating-cta">
          {siteConfig.nav.floatingCta.label}
        </Link>
        <noscript>
          <style>{"@media (max-width:720px) { .pill-nav-wrap .pill-nav { flex-wrap:wrap; gap:4px; border-radius:18px; } .pill-nav-wrap .mobile-menu-btn { display:none; } .pill-nav-wrap .pill-links { display:flex; flex-wrap:wrap; gap:4px 12px; } .hero-section { padding-top:121px; } }"}</style>
        </noscript>
      </header>

      <main>
        {/* 1. Gridded Paper Hero */}
        <div id="hero">
        <section className="hero-section paper-grid">
          <svg
            aria-hidden="true"
            viewBox="0 0 1440 900"
            preserveAspectRatio="none"
            style={{
              position: "absolute",
              inset: 0,
              width: "100%",
              height: "100%",
              pointerEvents: "none",
              zIndex: 1,
            }}
          >
            {/* Flowing Classic Chalk skating-track curve & top sweep */}
            <path
              d="M -60 250 Q 240 215 470 -20 L 530 -20 Q 285 265 -60 300 Z"
              fill="#FCF8F5"
            />
            <path
              d="M -60 250 Q 240 215 470 -20"
              fill="none"
              stroke="#5F1D00"
              strokeWidth="2.5"
            />
            <path
              d="M -60 300 Q 285 265 530 -20"
              fill="none"
              stroke="#5F1D00"
              strokeWidth="2.5"
            />
            {/* Curved Classic Chalk ground surface beneath the roller skates */}
            <path
              d="M -120 675 Q 720 490 1320 635 Q 1460 670 1360 760 L 1120 940 L -120 940 Z"
              fill="#FCF8F5"
            />
            <path
              d="M -120 675 Q 720 490 1320 635 Q 1460 670 1360 760 L 1120 940"
              fill="none"
              stroke="#5F1D00"
              strokeWidth="3"
            />
            <path
              d="M -60 930 Q 620 600 1240 720 Q 1360 745 1280 820 L 1060 940"
              fill="none"
              stroke="#5F1D00"
              strokeWidth="2"
              opacity="0.7"
            />
          </svg>
          <div className="hero-signature"
            style={{
              position: "relative",
              zIndex: 3,
              fontFamily: "'Rajdhani', 'Manrope', sans-serif",
              fontSize: "0.84rem",
              fontWeight: 700,
              letterSpacing: "0.24em",
              color: "#FCF8F5",
              textTransform: "uppercase",
              marginBottom: 8,
              width: "fit-content",
              maxWidth: "100%",
              padding: "3px 4px",
            }}
          >
            SPEED · SKILL · COMMUNITY
          </div>
          <h1 className={`hero-headline-split ${logoDrawing ? "dimmed" : ""}`}>
            <span className="hero-headline-left">
              <span className="hero-headline-ink" style={{ color: "#5F1D00" }}>It begins</span>{" "}
            </span>
            <span className="hero-headline-right">
              <span style={{ color: "#5F1D00" }}>with a </span>
              <span
                style={{
                  color: "#FCF8F5",
                  fontStyle: "italic",
                  borderBottom: "5px solid #FCF8F5",
                  paddingBottom: 2,
                }}
              >
                roll.
              </span>
            </span>
          </h1>

          <div className="hero-stage">
            <HeroSkate3D
              scrollProgressRef={scrollProgressRef}
              fallbackLabel={siteConfig.hero.fallbackLabel}
            />
          </div>

          <div className="hero-bottom">
            <a href={siteConfig.hero.cta.href} className="pill-cta"
              onClick={event => {
                if (assembled || event.metaKey || event.ctrlKey || event.shiftKey) return;
                const hero = document.getElementById("hero");
                if (!hero) return;
                event.preventDefault();
                const assembly = ScrollTrigger.getById("skate-assembly");
                window.scrollTo({ top: assembly?.end ?? window.scrollY + hero.getBoundingClientRect().top,
                  behavior: "smooth" });
              }}>
              <span className="pill-cta-icon" aria-hidden="true">
                <ArrowRight size={15} />
              </span>
              <span>{assembled ? "Watch sessions" : siteConfig.hero.cta.label}</span>
            </a>
          </div>
        </section>

        </div>

        {/* 2. Skating showcase — 3D cascading depth-stack deck */}
        <ShowcaseDepthDeck
          sectionRef={showcaseRef}
          progressSetterRef={showcaseProgressSetterRef}
          scrollTriggerRef={showcaseScrollTriggerRef}
          eyebrow={siteConfig.showcase.eyebrow}
          items={siteConfig.showcase.items}
        />

        {/* 3. Composable Craft / Modular Cube Assembly */}
        <section
          id={siteConfig.craft.id}
          ref={craftRef}
          className="craft-section"
          aria-labelledby="craft-heading"
          style={{ position: "relative", overflow: "hidden", backgroundColor: "#2E1509" }}
        >
          <KineticTunnelBg />
          <div className="craft-inner" style={{ position: "relative", zIndex: 2 }}>
            <h2 id="craft-heading" className="sr-only">
              {siteConfig.craft.headline}
            </h2>

            <div className="craft-stage">
              <div className="craft-narrative">
                <div className="craft-stage-meta">
                  <span className="craft-step-label">Studio sequence</span>
                  <span className="craft-stage-counter">
                    Stage {String(craftStep + 1).padStart(2, "0")} / {String(siteConfig.craft.modules.length).padStart(2, "0")}
                  </span>
                </div>
                <h3 className="craft-stage-title">{siteConfig.craft.modules[craftStep].title}</h3>

                <p className="craft-statement">
                  {siteConfig.craft.modules[craftStep].statement}
                </p>
                <div className="craft-stage-rail" aria-hidden="true">
                  {siteConfig.craft.modules.map((module, index) => (
                    <span key={module.step} data-reached={index <= craftStep} />
                  ))}
                </div>

              </div>

              <CraftCube3D
                progressRef={craftProgressRef}
                fallbackLabel={siteConfig.craft.cubeFallbackLabel}
                video={siteConfig.craft.video}
              />
            </div>

            <div className={`craft-scroll-cue ${craftDone ? "hidden" : ""}`} aria-hidden="true">
              <span className="craft-lime-dot" />
              <ChevronDown size={14} />
              <span>{siteConfig.craft.scrollCue}</span>
            </div>
          </div>
        </section>

        {/* 4. Achievements & Winning Moments — Scroll-Driven 3D Coverflow Gallery */}
        <AchievementsCoverflow
          id={siteConfig.services.id}
          heading={siteConfig.services.heading}
          cards={siteConfig.services.cards}
          sectionRef={achievementsRef}
          progressSetterRef={achievementsProgressSetterRef}
          scrollTriggerRef={achievementsScrollTriggerRef}
        />

        {/* 5. Ways to Roll (Collaboration & Passes) */}
        <section id={siteConfig.workTogether.id} className="work-section" aria-labelledby="work-heading">
          <div className="container-wide">
            <div className="section-header-row">
              <h2 id="work-heading" className="section-title">
                {siteConfig.workTogether.heading}
              </h2>
            </div>

            <div className="work-grid">
              {siteConfig.workTogether.cards.map((card) => {
                if (card.theme === "grid") {
                  return (
                    <article key={card.id} id={card.id} className="work-card theme-grid paper-grid">
                      <h3 className="grid-card-question">{card.question}</h3>
                      <Link href={card.ctaHref} className="grid-card-action">
                        <span className="circle-arrow-btn" aria-hidden="true">
                          <ArrowUpRight size={22} />
                        </span>
                        <span>{card.ctaLabel}</span>
                      </Link>
                    </article>
                  );
                }

                return (
                  <article
                    key={card.id}
                    id={card.id}
                    className={`work-card ${card.theme === "dark" ? "theme-dark" : "theme-ash"}`}
                  >
                    <div>
                      <span className="work-eyebrow">{card.eyebrow}</span>
                      <div className="work-price-row">
                        <span className="work-price">{card.price}</span>
                        <span className="work-unit">{card.unit}</span>
                      </div>
                      <p className="work-desc">{card.description}</p>

                      <div className="best-for">
                        <span>{card.bestForLabel}</span>
                        <Sun size={16} aria-hidden="true" />
                      </div>

                      <ul className="work-bullets">
                        {card.bullets.map((b) => (
                          <li key={b}>
                            <span className="arrow-accent" aria-hidden="true">
                              ↗
                            </span>
                            <span>{b}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <Link href={card.ctaHref} className="work-cta-btn">
                      <span className="work-cta-circle" aria-hidden="true">
                        <ArrowRight size={15} />
                      </span>
                      <span>{card.ctaLabel}</span>
                    </Link>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* 6. Cinematic Watercolour Ending CTA & Seamless Espresso Footer */}
        <section
          ref={endingRef}
          id={siteConfig.ending.id}
          className="ending-section"
          aria-labelledby="ending-heading"
        >
          {/* Unified SVG coordinate stage: keeps both skaters' wheels locked onto the painted road lanes */}
          <div className="ending-media-layer" aria-hidden="true">
            <CtaTrackScene containerRef={endingRef} />
            <div className="ending-fog-layer" />
            <div className="ending-left-scrim" />
            <div className="ending-bottom-fade" />
          </div>

          {/* Layer 8: Crisp HTML content & actions */}
          <div className="ending-inner">
            <div className="ending-content">
              <span className="ending-eyebrow">{siteConfig.ending.eyebrow}</span>
              <h2 id="ending-heading" className="ending-headline">
                {siteConfig.ending.headline}
              </h2>
              <p className="ending-subcopy">{siteConfig.ending.subcopy}</p>

              <div className="ending-actions">
                <Link href={siteConfig.ending.primaryCta.href} className="ending-primary-btn">
                  <span className="ending-btn-label">{siteConfig.ending.primaryCta.label}</span>
                  <span className="ending-btn-arrow" aria-hidden="true">
                    <ArrowUpRight size={17} strokeWidth={2} />
                  </span>
                </Link>
                <a href="#hero" className="ending-back-top">
                  {siteConfig.ending.backToTopLabel}
                </a>
              </div>
            </div>
          </div>
        </section>

        <footer className="ending-footer" aria-label="IRSSPL Footer">
          <div className="ending-footer-inner">
            <a
              href="#hero"
              className="ending-footer-logo"
              aria-label="IRSSPL — Indian Roller Speed Skating Premier League"
            >
              <IrssplLogoSvg variant="dark" />
            </a>

            <nav className="ending-footer-links" aria-label="Footer navigation">
              <Link href="/events">Events &amp; Results</Link>
              <Link href="/login">Member Login</Link>
              <Link href="/membership">Verify ID</Link>
              <Link href="/spot-register">External Venue QR</Link>
            </nav>
          </div>
        </footer>
      </main>
    </>
  );
}
