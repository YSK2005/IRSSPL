import { useEffect, useRef, useState } from "react";
import { Pause, Play, Volume2, VolumeX } from "lucide-react";

/**
 * Renders the video clip (or vector fallback if unavailable) for each
 * Selected Builds & Sessions card. Pauses automatically when offscreen or when
 * reduced motion is requested, with clean Play/Pause and Mute toggles.
 */
export default function ShowcaseVisual({
  type,
  metric,
  title,
  videoSrc,
  videoPosition = "center center",
  cropLetterbox = false,
}) {
  const wrapRef = useRef(null);
  const videoRef = useRef(null);
  const [videoFailed, setVideoFailed] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [isPlaying, setIsPlaying] = useState(false);

  useEffect(() => {
    const el = wrapRef.current;
    const vid = videoRef.current;
    if (!el || !vid || videoFailed) return undefined;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries[0]?.isIntersecting ?? false;
        if (visible && !prefersReduced) {
          vid.play().then(() => setIsPlaying(true)).catch(() => {});
        } else {
          vid.pause();
          setIsPlaying(false);
        }
      },
      { threshold: 0.25 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [videoFailed]);

  if (videoSrc && !videoFailed) {
    return (
      <div ref={wrapRef} className="showcase-visual showcase-video-wrap">
        <video
          ref={videoRef}
          className={`showcase-video ${cropLetterbox ? "crop-letterbox" : ""}`}
          src={videoSrc}
          muted={isMuted}
          loop
          playsInline
          preload="metadata"
          aria-label={`${title} skating video`}
          style={{ objectPosition: videoPosition }}
          onError={() => setVideoFailed(true)}
        />

        <span className="showcase-metric-badge">{metric}</span>

        <div className="showcase-video-controls">
          <button
            type="button"
            className="video-ctrl-btn"
            aria-label={isPlaying ? `Pause ${title}` : `Play ${title}`}
            onClick={() => {
              const vid = videoRef.current;
              if (!vid) return;
              if (vid.paused) {
                vid.play().then(() => setIsPlaying(true)).catch(() => {});
              } else {
                vid.pause();
                setIsPlaying(false);
              }
            }}
          >
            {isPlaying ? <Pause size={14} /> : <Play size={14} />}
          </button>

          <button
            type="button"
            className="video-ctrl-btn"
            aria-label={isMuted ? `Unmute ${title}` : `Mute ${title}`}
            onClick={() => setIsMuted((m) => !m)}
          >
            {isMuted ? <VolumeX size={14} /> : <Volume2 size={14} />}
          </button>
        </div>
      </div>
    );
  }

  if (type === "wheel-cutaway") {
    return (
      <div
        className="showcase-visual"
        style={{ background: "radial-gradient(circle at 60% 40%, #1d2836 0%, #0d1117 100%)" }}
      >
        <svg viewBox="0 0 420 260" width="100%" height="100%" aria-hidden="true">
          <g stroke="rgba(255,255,255,0.08)" strokeWidth="1">
            <line x1="70" y1="0" x2="70" y2="260" />
            <line x1="210" y1="0" x2="210" y2="260" />
            <line x1="350" y1="0" x2="350" y2="260" />
            <line x1="0" y1="130" x2="420" y2="130" />
          </g>
          <ellipse cx="215" cy="134" rx="112" ry="86" fill="none" stroke="#8fb3ff" strokeWidth="2.5" opacity="0.7" />
          <ellipse cx="215" cy="130" rx="92" ry="70" fill="#182230" stroke="#c4dec9" strokeWidth="2" />
          <ellipse cx="215" cy="130" rx="56" ry="42" fill="#cf5541" opacity="0.9" />
          <circle cx="215" cy="130" r="22" fill="#141414" stroke="#faf8f5" strokeWidth="2" />
          <circle cx="195" cy="116" r="10" fill="#abcb41" />
          <circle cx="238" cy="144" r="7" fill="#eae6e5" />
          <text x="26" y="232" fill="#eae6e5" fontFamily="Space Mono, monospace" fontSize="11">
            IRSSPL Â· {metric}
          </text>
        </svg>
      </div>
    );
  }

  if (type === "lace-weave") {
    return (
      <div className="showcase-visual" style={{ background: "#0b221a" }}>
        <svg viewBox="0 0 420 260" width="100%" height="100%" aria-hidden="true">
          <path
            d="M 40 240 L 175 110 L 40 20"
            fill="none"
            stroke="#9be0b5"
            strokeWidth="22"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M 380 20 L 210 130 L 380 240"
            fill="none"
            stroke="#c4dec9"
            strokeWidth="22"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M 150 40 L 265 130 L 150 220"
            fill="none"
            stroke="#59b882"
            strokeWidth="12"
            strokeDasharray="6 8"
            strokeLinecap="round"
          />
          <text x="24" y="234" fill="#c4dec9" fontFamily="Space Mono, monospace" fontSize="11">
            INDOOR RHYTHM Â· {metric}
          </text>
        </svg>
      </div>
    );
  }

  if (type === "fit-card") {
    return (
      <div className="showcase-visual" style={{ background: "#e5e1f7" }}>
        <svg viewBox="0 0 420 260" width="100%" height="100%" aria-hidden="true">
          <rect x="34" y="28" width="352" height="204" rx="18" fill="#ffffff" stroke="#141414" strokeWidth="1.5" />
          <circle cx="88" cy="84" r="24" fill="#cf5541" />
          <rect x="128" y="68" width="180" height="14" rx="7" fill="#141414" />
          <rect x="128" y="92" width="124" height="10" rx="5" fill="#8b8680" />
          <rect x="64" y="136" width="292" height="1" fill="#eae6e5" />
          <rect x="64" y="156" width="84" height="44" rx="10" fill="#eae6e5" />
          <rect x="164" y="156" width="84" height="44" rx="10" fill="#c4dec9" />
          <rect x="264" y="156" width="92" height="44" rx="10" fill="#141414" />
          <text x="278" y="182" fill="#faf8f5" fontFamily="Space Mono, monospace" fontSize="11">
            {metric}
          </text>
        </svg>
      </div>
    );
  }

  return (
    <div className="showcase-visual" style={{ background: "#faf8f5" }}>
      <svg viewBox="0 0 420 260" width="100%" height="100%" aria-hidden="true">
        <circle cx="230" cy="126" r="88" fill="#d97b29" opacity="0.92" />
        <path
          d="M 135 66 L 185 66 L 198 134 L 278 144 C 296 146 302 168 286 176 L 130 176 Z"
          fill="#141414"
        />
        <rect x="142" y="178" width="132" height="10" rx="4" fill="#eae6e5" stroke="#141414" strokeWidth="1.5" />
        <circle cx="158" cy="204" r="18" fill="#cf5541" stroke="#141414" strokeWidth="2.5" />
        <circle cx="256" cy="204" r="18" fill="#abcb41" stroke="#141414" strokeWidth="2.5" />
        <circle cx="158" cy="204" r="6" fill="#faf8f5" />
        <circle cx="256" cy="204" r="6" fill="#faf8f5" />
        <text x="24" y="236" fill="#141414" fontFamily="Space Mono, monospace" fontSize="11">
          PARK GEOMETRY Â· {metric}
        </text>
      </svg>
    </div>
  );
}

