import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ArrowRight, ArrowUpRight, ChevronDown, Sun } from "lucide-react";
import { siteConfig } from "./config/siteConfig";
import HeroSkate3D from "./components/HeroSkate3D";
import ShowcaseVisual from "./components/ShowcaseVisual";
import CraftCube3D from "./components/CraftCube3D";
import IrssplLogoSvg from "./components/IrssplLogoSvg";

gsap.registerPlugin(ScrollTrigger);

export default function App() {
  const scrollProgressRef = useRef(0);
  const craftProgressRef = useRef(0);
  const showcaseRef = useRef(null);
  const trackRef = useRef(null);
  const craftRef = useRef(null);

  const [menuOpen, setMenuOpen] = useState(false);
  const [showFloatingCta, setShowFloatingCta] = useState(false);
  const [logoDrawing, setLogoDrawing] = useState(false);
  const [craftStep, setCraftStep] = useState(0);
  const [craftDone, setCraftDone] = useState(false);

  // GSAP ScrollTrigger choreography (forward + reverse scroll)
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const mm = gsap.matchMedia();

    const ctx = gsap.context(() => {
      ScrollTrigger.create({
        trigger: "#hero",
        start: "top top",
        end: () => `+=${window.innerHeight * 3.8}`,
        pin: reduced ? false : ".hero-section",
        anticipatePin: 1,
        invalidateOnRefresh: true,
        scrub: true,
        onUpdate: (self) => {
          const p = reduced ? 1 : self.progress;
          scrollProgressRef.current = p;
          setShowFloatingCta(p >= 1);
          setLogoDrawing(!reduced && p > 0.05 && p < 0.68);
        },
      });

      if (reduced) {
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

      mm.add("(min-width: 900px)", () => {
        const track = trackRef.current;
        const section = showcaseRef.current;
        if (track && section) {
          const getDistance = () =>
            Math.max(0, track.scrollWidth - window.innerWidth + 80);

          gsap.to(track, {
            x: () => -getDistance(),
            ease: "none",
            scrollTrigger: {
              trigger: section,
              pin: true,
              scrub: 0.8,
              invalidateOnRefresh: true,
              end: () => `+=${getDistance()}`,
            },
          });
        }

        if (craftRef.current) {
          ScrollTrigger.create({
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

      mm.add("(max-width: 899px)", () => {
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

      gsap.from(".service-card", {
        y: 28,
        opacity: 0,
        duration: 0.6,
        stagger: 0.12,
        ease: "power2.out",
        scrollTrigger: {
          trigger: `#${siteConfig.services.id}`,
          start: "top 80%",
          toggleActions: "play none none reverse",
        },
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
    });

    const onLoad = () => ScrollTrigger.refresh();
    window.addEventListener("load", onLoad);

    return () => {
      window.removeEventListener("load", onLoad);
      ctx.revert();
      mm.revert();
    };
  }, []);

  return (
    <>
      {/* Pill-Shaped Floating Navigation */}
      <header className="pill-nav-wrap">
        <a
          href="#hero"
          className="top-logo-link"
          aria-label="IRSSPL — Indian Rolling Speed Skating Premier League"
        >
          <IrssplLogoSvg variant="dark" />
        </a>

        <nav className="pill-nav" aria-label={siteConfig.nav.ariaLabel}>
          <a href="#hero" className="pill-brand">
            <span>{siteConfig.brand.name}</span>
          </a>

          <ul className={`pill-links ${menuOpen ? "open" : ""}`}>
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
          </ul>

          <button
            type="button"
            className="mobile-menu-btn"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((prev) => !prev)}
          >
            {menuOpen ? "Close" : "Menu"}
          </button>
        </nav>

        {siteConfig.nav.floatingCta.href.startsWith("/") ? (
          <Link
            href={siteConfig.nav.floatingCta.href}
            className={`floating-cta ${showFloatingCta ? "visible" : ""}`}
          >
            {siteConfig.nav.floatingCta.label}
          </Link>
        ) : (
          <a
            href={siteConfig.nav.floatingCta.href}
            className={`floating-cta ${showFloatingCta ? "visible" : ""}`}
          >
            {siteConfig.nav.floatingCta.label}
          </a>
        )}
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
            {/* Dynamic Deep Slate diagonal geometry */}
            <polygon points="0,0 440,0 165,310 0,310" fill="#303B3B" opacity="0.94" />
            <polygon points="1440,560 1440,900 980,900 1230,560" fill="#303B3B" opacity="0.94" />
            {/* Subtle Vibrant Orange racing stripes */}
            <polygon points="440,0 462,0 187,310 165,310" fill="#F4510B" />
            <polygon points="1230,560 1252,560 1002,900 980,900" fill="#F4510B" />
            {/* Minimal skating-track-inspired curved lines */}
            <path d="M -80 650 Q 420 510 1520 690" fill="none" stroke="#303B3B" strokeWidth="1.5" opacity="0.16" />
            <path d="M -80 685 Q 430 545 1520 725" fill="none" stroke="#F4510B" strokeWidth="1.2" opacity="0.28" />
          </svg>
          <div
            style={{
              position: "relative",
              zIndex: 3,
              fontFamily: "'Rajdhani', 'Sora', sans-serif",
              fontSize: "0.82rem",
              fontWeight: 700,
              letterSpacing: "0.22em",
              color: "#303B3B",
              textTransform: "uppercase",
              marginBottom: 8,
            }}
          >
            SPEED · SKILL · COMMUNITY
          </div>
          <h1 className={`hero-headline-split ${logoDrawing ? "dimmed" : ""}`}>
            <span className="hero-headline-left">
              <span style={{ color: "#303B3B" }}>It begins</span>
            </span>
            <span className="hero-headline-right">
              <span style={{ color: "#303B3B" }}>with a </span>
              <span
                style={{
                  color: "#F4510B",
                  fontStyle: "italic",
                  borderBottom: "4px solid #F4510B",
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
            <a href={siteConfig.hero.cta.href} className="pill-cta">
              <span className="pill-cta-icon" aria-hidden="true">
                <ArrowRight size={15} />
              </span>
              <span>{siteConfig.hero.cta.label}</span>
            </a>
          </div>
        </section>

        </div>

        {/* 2. Horizontal Skate Showcase (Vertical Stack on Mobile) */}
        <section
          id={siteConfig.showcase.id}
          ref={showcaseRef}
          className="showcase-section"
          aria-labelledby="showcase-heading"
        >
          <div className="showcase-header">
            <span id="showcase-heading" className="section-eyebrow">
              {siteConfig.showcase.eyebrow}
            </span>
          </div>

          <div ref={trackRef} className="showcase-track">
            {siteConfig.showcase.items.map((item) => (
              <article
                key={item.id}
                id={item.id}
                className={`showcase-card ${item.frameTone === "mint" ? "tone-mint" : ""}`}
              >
                <ShowcaseVisual
                  type={item.visualType}
                  metric={item.metric}
                  title={item.title}
                  videoSrc={item.videoSrc}
                  videoPosition={item.videoPosition}
                  cropLetterbox={item.cropLetterbox}
                />
                <div className="showcase-card-footer">
                  <h2 className="showcase-card-title">{item.title}</h2>
                  <div className="tag-row">
                    {item.tags.map((tag) => (
                      <span key={tag} className="tag-pill">
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
                <p style={{ margin: "0 4px", fontSize: "0.88rem", color: "var(--ink)", opacity: 0.86 }}>
                  {item.caption}
                </p>
              </article>
            ))}
          </div>

          <p className="bridge-statement">{siteConfig.showcase.bridgeCopy}</p>
        </section>

        {/* 3. Composable Craft / Modular Cube Assembly */}
        <section
          id={siteConfig.craft.id}
          ref={craftRef}
          className="craft-section dark-grid"
          aria-labelledby="craft-heading"
        >
          <div className="craft-inner">
            <h2 id="craft-heading" className="sr-only">
              {siteConfig.craft.headline}
            </h2>

            <div className="craft-stage">
              <div className="craft-narrative">
                <span className="craft-step-label">
                  {siteConfig.craft.modules[craftStep].step} —{" "}
                  {siteConfig.craft.modules[craftStep].title}
                </span>

                <p className="craft-statement">
                  {siteConfig.craft.modules[craftStep].statement}
                </p>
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

        {/* 4. Achievements & Winning Moments */}
        <section id={siteConfig.services.id} className="services-section" aria-labelledby="services-heading">
          <div className="container-wide">
            <div className="section-header-row">
              <h2 id="services-heading" className="section-title">
                {siteConfig.services.heading}
              </h2>
              <span className="featured-note">{siteConfig.services.featuredNote}</span>
            </div>

            <div className="services-grid">
              {siteConfig.services.cards.map((card) => (
                <article key={card.id} id={card.id} className="service-card">
                  <div className="achievement-photo-box">
                    <img
                      className="achievement-photo"
                      src={card.imageSrc}
                      alt={card.imageAlt}
                      loading="lazy"
                    />
                    {card.badge && (
                      <span className="achievement-badge">{card.badge}</span>
                    )}
                  </div>

                  <div>
                    <h3 style={{ margin: "0 0 6px", fontSize: "1.12rem" }}>{card.title}</h3>
                    <p style={{ margin: 0, fontSize: "0.9rem", color: "var(--paper-alt)", opacity: 0.88 }}>
                      {card.description}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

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
                      <div className="grid-card-action">
                        <Link
                          href={card.ctaHref}
                          className="circle-arrow-btn"
                          aria-label={card.ctaLabel}
                        >
                          <ArrowUpRight size={22} />
                        </Link>
                        <span>{card.ctaLabel}</span>
                      </div>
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

        {/* 6. Narrative Ending (No Fake Business Footer) */}
        <section id={siteConfig.ending.id} className="ending-section paper-grid" aria-labelledby="ending-heading">
          <span className="section-eyebrow">{siteConfig.ending.eyebrow}</span>
          <h2 id="ending-heading" className="ending-headline">
            {siteConfig.ending.headline}
          </h2>
          <p className="ending-subcopy">{siteConfig.ending.subcopy}</p>

          <div className="ending-actions">
            <Link
              href={siteConfig.ending.primaryCta.href || "/login"}
              className="pill-cta"
            >
              <span className="pill-cta-icon" aria-hidden="true">
                <ArrowRight size={15} />
              </span>
              <span>{siteConfig.ending.primaryCta.label}</span>
            </Link>
            <a
              href="#hero"
              style={{ fontWeight: 600, fontSize: "0.92rem", padding: "10px 14px" }}
            >
              {siteConfig.ending.backToTopLabel}
            </a>
          </div>

          <div className="ending-meta">
            <span>{siteConfig.brand.name}</span>
            <span>
              <Link href="/login" style={{ marginRight: 16 }}>
                Member Login
              </Link>
              <Link href="/membership" style={{ marginRight: 16 }}>
                Verify ID
              </Link>
              <Link href="/spot-register">External Venue QR</Link>
            </span>
          </div>
        </section>
      </main>
    </>
  );
}
