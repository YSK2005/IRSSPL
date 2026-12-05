/**
 * Editable configuration for the IRSSPL Roller Skate Landing Page.
 * Every visible copy string, color token, card, and accessibility label
 * can be updated here without touching component code.
 */
export const siteConfig = {
  brand: {
    name: "IRSSPL",
    tagline: "Roller systems that stay planted once the wheels start turning.",
    emblemLabel: "IRSSPL Roller Collective emblem",
  },

  colors: {
    paper: "#FAF8F5",
    paperAlt: "#F4F1EC",
    gridLine: "rgba(207, 85, 65, 0.14)",
    gridLineDark: "rgba(255, 255, 255, 0.08)",
    ink: "#141414",
    mutedAsh: "#EAE6E5",
    terracotta: "#CF5541",
    mint: "#C4DEC9",
    accentLime: "#ABCB41",
    grayText: "#5A5652",
  },

  nav: {
    ariaLabel: "Primary landing page navigation",
    links: [
      { id: "nav-studio", label: "Studio.", href: "#hero" },
      { id: "nav-showcase", label: "Showcase.", href: "#showcase" },
      { id: "nav-craft", label: "About Us.", href: "#craft" },
      { id: "nav-work", label: "Roll Together.", href: "#work-together" },
    ],
    floatingCta: {
      label: "Roll Together",
      href: "#work-together",
    },
  },

  hero: {
    assetSlot: "hero-spinning-skate",
    headlineLine1: "It begins",
    headlineLine2: "with a roll",
    interactionHint: "Scroll to draw\nEight wheels. One mark.",
    assembledHint: "Hold to spin\nDrag or press Space",
    cta: {
      label: "View Skates",
      href: "#showcase",
    },
    disciplines: [
      "Quad & Inline",
      "Rink Sessions",
      "Custom Builds",
    ],
    fallbackLabel: "Wheels enter from both left and right sides, leaving chevron tire traces that form the big IRSSPL logo before assembling two detailed quad roller skates.",
  },

  showcase: {
    id: "showcase",
    eyebrow: "Selected Builds & Sessions",
    bridgeCopy:
      "Every setup starts with a skater chasing cleaner flow — a sharper carve, a faster pack start, or a boot molded for long nights on the floor. More of it, just beyond this.",
    items: [
      {
        id: "portfolio-project-01",
        title: "Freestyle Slalom & Edge Flow",
        frameTone: "white",
        tags: ["#freestyle-inline", "#cone-slalom", "#edge-control"],
        metric: "One-Wheel Spin",
        caption: "Precision rocker alignment and ankle control through tight cone lines.",
        visualType: "wheel-cutaway",
        videoSrc: "/videos/build-01.mp4",
        videoPosition: "center 46%",
      },
      {
        id: "portfolio-project-02",
        title: "Track Pack Sprint Start",
        frameTone: "white",
        tags: ["#speed-pack", "#track-start", "#race-line"],
        metric: "Banked Track",
        caption: "Explosive standing launches and tight draft lines into Turn 1.",
        visualType: "lace-weave",
        videoSrc: "/videos/build-02.mp4",
        videoPosition: "center 56%",
      },
      {
        id: "portfolio-project-03",
        title: "Time-Trial Cornering",
        frameTone: "white",
        tags: ["#time-trial", "#lean-angle", "#aero-stride"],
        metric: "110mm Setup",
        caption: "Deep crossover grip holding speed cleanly along the banked apex.",
        visualType: "fit-card",
        videoSrc: "/videos/build-03.mp4",
        videoPosition: "center 44%",
      },
      {
        id: "portfolio-project-04",
        title: "Indoor Wood 300m Heat",
        frameTone: "white",
        tags: ["#indoor-rink", "#300m-sprint", "#wood-floor"],
        metric: "Wood Floor",
        caption: "High-durometer indoor grip built for close passes on coated hardwood.",
        visualType: "skate-silhouette",
        videoSrc: "/videos/build-04.mp4",
        videoPosition: "center center",
        cropLetterbox: true,
      },
    ],
  },

  craft: {
    id: "craft",
    eyebrow: "Composable Architecture",
    headline: "Built piece by piece to hold speed, edge, and balance.",
    subcopy:
      "Scroll to assemble the core layers of an IRSSPL setup — from stitched cuff to ceramic bearing.",
    cubeFallbackLabel:
      "64 double-size modular cubes displaying skating videos repeatedly as they assemble layer by layer into one giant 4x4x4 cube",
    scrollCue: "SCROLL",
    videos: [
      { src: "/videos/build-01.mp4", repeatY: 0.56 },
      { src: "/videos/build-02.mp4", repeatY: 0.56 },
      { src: "/videos/build-03.mp4", repeatY: 0.56 },
      { src: "/videos/build-04.mp4", repeatY: 0.34 },
    ],
    modules: [
      {
        id: "craft-module-01",
        step: "01",
        title: "Find Your Balance",
        statement:
          "Every great skater starts with one brave push — lace up, trust your edges, and let the first stride carry you.",
        detail: "First stride confidence on the floor.",
        spec: "Start Rolling",
      },
      {
        id: "craft-module-02",
        step: "02",
        title: "Own the Curve",
        statement:
          "Falls are only checkpoints on the track. Lean deeper into the turn, hold your line, and rise faster every lap.",
        detail: "Fearless edge control at speed.",
        spec: "Hold the Line",
      },
      {
        id: "craft-module-03",
        step: "03",
        title: "Chase the Rhythm",
        statement:
          "Speed is built in the quiet reps — clean crossovers, steady breath, and wheels humming in sync with your pulse.",
        detail: "Momentum forged lap after lap.",
        spec: "Keep the Pace",
      },
      {
        id: "craft-module-04",
        step: "04",
        title: "Roll Without Limits",
        statement:
          "Sixty-four moments of grit lock into one unstoppable glide — when your wheels hit the wood, nothing holds you back.",
        detail: "Built from every stride you earned.",
        spec: "Full Throttle",
      },
    ],
  },

  services: {
    id: "achievements",
    heading: "Achievements",
    featuredNote: "IRSSPL Podium & Finals",
    cards: [
      {
        id: "service-card-01",
        title: "Banked Track Gold",
        description:
          "Top podium finish on the 200m banked circuit — precision edge hold through every high-speed apex.",
        badge: "1st Place · Speed Track",
        imageSrc: "/images/win-01.jpg",
        imageAlt:
          "Roller speed skater celebrating on the top championship podium step holding a gold medal",
      },
      {
        id: "service-card-02",
        title: "Freestyle Slalom Finals",
        description:
          "Championship trophy performance combining single-wheel balance, technical footwork, and clean cone flow.",
        badge: "Champion · Slalom",
        imageSrc: "/images/win-02.jpg",
        imageAlt:
          "Freestyle inline slalom skater holding a championship trophy beside colorful slalom cones",
      },
      {
        id: "service-card-03",
        title: "Indoor Relay Sprint Win",
        description:
          "Coordinated team sprint finish across coated hardwood — fast exchanges and locked indoor traction.",
        badge: "Team Gold · 300m Relay",
        imageSrc: "/images/win-03.jpg",
        imageAlt:
          "Roller speed skating relay teammates raising hands in victory on an indoor hardwood rink",
      },
    ],
  },

  workTogether: {
    id: "work-together",
    heading: "Memberships",
    cards: [
      {
        id: "work-together-card-01",
        theme: "dark",
        eyebrow: "Student Membership",
        price: "Student Pass",
        unit: "Skaters",
        description:
          "For school and academy skaters learning fundamentals, building track speed, and training regularly on the rink floor.",
        bestForLabel: "Includes",
        bullets: [
          "Weekly coached rink & banked track sessions",
          "Level-by-level edge, balance & sprint training",
          "Skate fit, wheel & bearing safety checkups",
          "IRSSPL club time trials & championship entry",
        ],
        ctaLabel: "Join Student Pass",
        ctaHref: "#ending",
      },
      {
        id: "work-together-card-02",
        theme: "ash",
        eyebrow: "Coach Membership",
        price: "Coach Pass",
        unit: "Certified",
        description:
          "For roller skating coaches leading structured training squads, running drills, and mentoring athletes on track and hardwood.",
        bestForLabel: "Includes",
        bullets: [
          "Reserved rink & track training slot access",
          "Student batch roster & progression tracking",
          "High-speed race timing & video review tools",
          "Official IRSSPL clinic & camp accreditation",
        ],
        ctaLabel: "Join Coach Pass",
        ctaHref: "#ending",
      },
      {
        id: "work-together-card-03",
        theme: "grid",
        question: "Not sure\nwhat\nfits?",
        ctaLabel: "Let's talk",
        ctaHref: "#ending",
      },
    ],
  },

  testimonials: {
    heading: "On the Floor",
    items: [
      {
        id: "testimonial-01",
        quote:
          "Zero heel slip from day one. The 15-degree plate setup completely changed how I hold inside edges.",
        author: "Aarav M.",
        role: "Rhythm Skater",
      },
      {
        id: "testimonial-02",
        quote:
          "Swapped to their 78A street wheels for rough asphalt — silent roll and zero vibration.",
        author: "Meera K.",
        role: "Urban Cruiser",
      },
      {
        id: "testimonial-03",
        quote:
          "Two coaching nights fixed my T-stop and gave me the confidence to drop into the bowl.",
        author: "Rohan S.",
        role: "Park Rider",
      },
    ],
  },

  ending: {
    id: "ending",
    eyebrow: "Start Your Roll",
    headline: "Ready when you are.",
    subcopy:
      "Drop in for a boot fitting, test a wheel compound on the wood, or join the next evening session at IRSSPL.",
    primaryCta: {
      label: "Reserve a Session",
      email: "hello@irsspl.example",
    },
    backToTopLabel: "Back to top ↑",
    note: "IRSSPL Roller Skate Landing Page — Editable Config",
  },
};
