/**
 * FootConnect design tokens — "Pitch Dark Kinetic" (Stadium-at-Night).
 * Extracted from Stitch MCP: FootConnect Arena Infrastructure (project 17220594494476272576).
 * Plain cross-platform values so Web and Mobile can share them cleanly.
 */

export const colors = {
  // ---- Pitch Dark Kinetic Surfaces (Stadium-at-Night) ----
  layer0: "#0A0F0A", // Deep dark pitch black
  layer1: "#141C14", // Surface card background with floodlight moss tint
  bgBase: "#0A0F0A",
  bgSunken: "#05070A",
  surface: "#111412",
  surfaceDim: "#111412",
  surfaceBright: "#373a38",
  surfaceContainerLowest: "#0c0f0d",
  surfaceContainerLow: "#191c1a",
  surfaceContainer: "#1d201e",
  surfaceContainerHigh: "#272b29",
  surfaceContainerHighest: "#323633",
  surfaceVariant: "#323633",
  surfaceTint: "#abd600",

  // Legacy surface ramps for backward compatibility
  surface1: "#141C14",
  surface2: "#1d201e",
  surface3: "#272b29",
  surfaceInset: "#0c0f0d",

  // ---- Text & On-Surface ----
  onSurface: "#e1e3e0",
  onSurfaceVariant: "#c4c9ac",
  onBackground: "#e1e3e0",
  inverseSurface: "#e1e3e0",
  inverseOnSurface: "#2e312f",
  textPrimary: "#e1e3e0",
  textSecondary: "#c4c9ac",
  textMuted: "#8e9379",
  textOnGreen: "#00210e",
  textOnLime: "#161e00",
  textLink: "#c3f400",
  paper: "#e1e3e0",

  // ---- Primary Brand (Neon Pitch Lime / Floodlight) ----
  primary: "#ffffff",
  onPrimary: "#283500",
  primaryContainer: "#c3f400",
  onPrimaryContainer: "#556d00",
  primaryFixed: "#c3f400",
  primaryFixedDim: "#abd600",
  onPrimaryFixed: "#161e00",
  onPrimaryFixedVariant: "#3c4d00",
  inversePrimary: "#506600",
  brand: "#c3f400",
  brandHover: "#d4ff33",
  brandPress: "#abd600",

  // ---- Secondary (Elo Green / Growth & Trust) ----
  secondary: "#e9ffeb",
  onSecondary: "#00391d",
  secondaryContainer: "#00fd93",
  onSecondaryContainer: "#00703e",
  secondaryFixed: "#5affa2",
  secondaryFixedDim: "#00e384",
  onSecondaryFixed: "#00210e",
  onSecondaryFixedVariant: "#00522c",
  accent: "#00fd93",

  // ---- Tertiary & Alerts (Alert Red / Loss & Fouls) ----
  tertiary: "#ffffff",
  onTertiary: "#680008",
  tertiaryContainer: "#ffdad6",
  onTertiaryContainer: "#ca081c",
  tertiaryFixed: "#ffdad6",
  tertiaryFixedDim: "#ffb3ac",
  onTertiaryFixed: "#410003",
  onTertiaryFixedVariant: "#930010",
  error: "#ffb4ab",
  onError: "#690005",
  errorContainer: "#93000a",
  onErrorContainer: "#ffdad6",

  // ---- Match & Status Semantics ----
  win: "#00fd93",
  winBg: "rgba(0, 253, 147, 0.12)",
  loss: "#ff3b3b",
  lossBg: "rgba(255, 59, 59, 0.12)",
  draw: "#ffb200",
  drawBg: "rgba(255, 178, 0, 0.12)",
  // Unranked chip: amber-grey, so "no rating yet" never reads as a draw (brief decision 1)
  statusUnranked: "#c9b38a",
  statusUnrankedBg: "rgba(201, 179, 138, 0.14)",
  success: "#00fd93",
  warning: "#ffb200",

  // ---- Dashboard states (Stadium-at-Night on the owner dashboard) ----
  successPress: "#00d67b",
  warningPress: "#d69500",
  onWarning: "#1f1400",
  alert: "#ff5449",
  alertPress: "#d9382f",
  waived: "#d0bcff",
  surfacePanel: "#151916",
  surfaceTile: "#141815",
  surfaceHover: "#343a37",
  danger: "#ff3b3b",
  info: "#34b7ff",
  tournament: "#ff9bd2",

  // ---- Outlines & Borders ----
  outline: "#8e9379",
  outlineVariant: "#444933",
  borderSubtle: "rgba(255, 255, 255, 0.07)",
  borderDefault: "rgba(255, 255, 255, 0.12)",
  borderStrong: "rgba(255, 255, 255, 0.20)",
  borderGreen: "rgba(195, 244, 0, 0.45)",

  // ---- Back-compat aliases ----
  primaryDark: "#abd600",
  background: "#0A0F0A",
  text: "#e1e3e0",
  border: "rgba(255, 255, 255, 0.12)",
} as const;

/** Gradient color stops */
export const gradients = {
  brand: ["#c3f400", "#00fd93"] as const,
  hero: ["#141C14", "#0A0F0A"] as const,
  pitch: ["#192319", "#0A0F0A"] as const,
  limeFade: ["rgba(195, 244, 0, 0.25)", "rgba(195, 244, 0, 0)"] as const,
  greenFade: ["rgba(0, 253, 147, 0.20)", "rgba(0, 253, 147, 0)"] as const,
  holographicElite: ["#c3f400", "#00fd93", "#38bdf8"] as const,
} as const;

export type TierName = "bronze" | "silver" | "gold" | "platinum" | "diamond" | "elite";

export const tiers: Record<TierName, { base: string; light: string; dark: string; grad: readonly string[] }> = {
  bronze: { base: "#CD7F32", light: "#ECAE73", dark: "#7E4A20", grad: ["#ECAE73", "#CD7F32", "#7E4A20"] },
  silver: { base: "#C0C0C0", light: "#EEF3F8", dark: "#7E8A97", grad: ["#EEF3F8", "#C0C0C0", "#7E8A97"] },
  gold: { base: "#FFD700", light: "#FFE89B", dark: "#B8862A", grad: ["#FFE89B", "#FFD700", "#B8862A"] },
  platinum: { base: "#57E0C6", light: "#B6F6EA", dark: "#1E9C86", grad: ["#B6F6EA", "#57E0C6", "#1E9C86"] },
  diamond: { base: "#8FB8FF", light: "#D6E5FF", dark: "#4F73C4", grad: ["#D6E5FF", "#8FB8FF", "#4F73C4"] },
  elite: { base: "#c3f400", light: "#e9ffeb", dark: "#00703e", grad: ["#c3f400", "#00fd93", "#38bdf8"] },
};

export const typography = {
  /** Triple-font hierarchy from Stitch */
  family: {
    display: "BarlowCondensed_800ExtraBold",
    headline: "BarlowCondensed_700Bold",
    headlineCondensed: "BarlowCondensed_700Bold",
    body: "Inter_400Regular",
    bodyMedium: "Inter_500Medium",
    bodySemiBold: "Inter_600SemiBold",
    bodyBold: "Inter_700Bold",
    stats: "JetBrainsMono_700Bold",
    statsRegular: "JetBrainsMono_400Regular",
    // Fallback/Legacy aliases
    sans: "Inter_400Regular",
    condensed: "BarlowCondensed_700Bold",
  },
  /** Type scale from Stitch designMd & theme */
  scale: {
    displayLg: { fontSize: 48, lineHeight: 52, letterSpacing: -0.02 * 48, fontWeight: "800" as const },
    headlineLg: { fontSize: 32, lineHeight: 36, letterSpacing: 0, fontWeight: "700" as const },
    headlineLgMobile: { fontSize: 28, lineHeight: 32, letterSpacing: -0.01 * 28, fontWeight: "700" as const },
    headlineMd: { fontSize: 22, lineHeight: 28, letterSpacing: 0, fontWeight: "700" as const },
    statsXl: { fontSize: 24, lineHeight: 24, letterSpacing: -0.05 * 24, fontWeight: "700" as const },
    statsMd: { fontSize: 16, lineHeight: 20, letterSpacing: -0.03 * 16, fontWeight: "700" as const },
    statsSm: { fontSize: 13, lineHeight: 16, letterSpacing: 0, fontWeight: "700" as const },
    bodyLg: { fontSize: 18, lineHeight: 26, letterSpacing: 0, fontWeight: "400" as const },
    bodyMd: { fontSize: 16, lineHeight: 24, letterSpacing: 0, fontWeight: "400" as const },
    bodySm: { fontSize: 14, lineHeight: 20, letterSpacing: 0, fontWeight: "400" as const },
    labelSm: { fontSize: 12, lineHeight: 16, letterSpacing: 0.05 * 12, fontWeight: "600" as const },
    labelXs: { fontSize: 10, lineHeight: 14, letterSpacing: 0.08 * 10, fontWeight: "700" as const },
  },
  // Legacy size numbers for compatibility
  size: {
    displayXl: 64,
    displayL: 48,
    displayM: 36,
    titleL: 32,
    titleM: 28,
    titleS: 22,
    bodyL: 16,
    bodyM: 14,
    bodyS: 12,
    caption: 11,
    micro: 10,
  },
  weight: {
    regular: "400",
    medium: "500",
    semibold: "600",
    bold: "700",
    extrabold: "800",
    black: "900",
  },
  lineHeight: { tight: 1.02, snug: 1.15, normal: 1.45, relaxed: 1.6 },
  letterSpacingEm: { tighter: -0.03, tight: -0.015, normal: 0, wide: 0.04, wider: 0.08, overline: 0.16 },
} as const;

export const spacing = {
  base: 4,
  xs: 8,
  sm: 16,
  md: 24,
  lg: 40,
  xl: 64,
  xxl: 48,
  gutter: 16,
  marginMobile: 16,
  marginDesktop: 48,
  // Layout helpers
  headerH: 56,
  tabbarH: 72,
  appWidth: 400,
} as const;

export const radii = {
  xs: 4,
  sm: 6,
  default: 4,
  md: 10,
  lg: 16,
  xl: 20,
  xxl: 28,
  pill: 999,
  full: 9999,
} as const;

/** React-Native-ready shadows and luminescent glows */
export const shadows = {
  card: { shadowColor: "#000000", shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.6, shadowRadius: 16, elevation: 6 },
  raised: { shadowColor: "#000000", shadowOffset: { width: 0, height: 14 }, shadowOpacity: 0.75, shadowRadius: 28, elevation: 12 },
  glowNeon: { shadowColor: "#c3f400", shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.45, shadowRadius: 15, elevation: 8 },
  glowSubtle: { shadowColor: "#c3f400", shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.18, shadowRadius: 8, elevation: 4 },
  glowGreen: { shadowColor: "#00fd93", shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.4, shadowRadius: 14, elevation: 6 },
  glowRed: { shadowColor: "#ff3b3b", shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.4, shadowRadius: 14, elevation: 6 },
} as const;

/**
 * Stadium: the colours of the Player app's glass bars, backdrop glows and raised surfaces
 * (Spec 16). Kept apart from `colors` so the dashboard doesn't carry them.
 */
export const stadium = {
  /** Shadow under raised panels and the floating bar. */
  shadow: "#000000",
  /** Tint inside the Liquid Glass of the bars (iOS 26 and later). */
  glassTint: "rgba(10, 15, 10, 0.35)",
  /** The dark see-through bar where glass doesn't exist. */
  barSurface: "rgba(22, 28, 23, 0.92)",
  /** Faint fills on dark: an outline button, a round top-bar button, a neutral chip, a countdown track. */
  fillFaint: "rgba(255, 255, 255, 0.04)",
  fillSoft: "rgba(255, 255, 255, 0.06)",
  fillChip: "rgba(255, 255, 255, 0.08)",
  fillTrack: "rgba(255, 255, 255, 0.1)",
  /** The edge of a crest. */
  crestStroke: "rgba(255, 255, 255, 0.22)",
  /** The info chip's background. */
  infoBg: "rgba(52, 183, 255, 0.14)",
  /** The floodlight glows and the turf under the stadium backdrop. */
  floodlightLeft: "#d9ffd0",
  floodlightLeftSoft: "#9fd18a",
  floodlightRight: "#e8fff0",
  turf: "#1f3a12",
  /** The Lineup's pitch from above at night: two mown stripes, chalk lines and the floodlit centre. */
  pitchTurf: "#16301c",
  pitchStripe: "#1b3a22",
  pitchLine: "rgba(233, 255, 235, 0.28)",
  pitchGlow: "#9fd18a",
  /** A player card's band, by the line the position plays in. Never lime. */
  lineKeeper: "#ffb200",
  lineDefence: "#34b7ff",
  lineMidfield: "#2ec4b6",
  lineAttack: "#ff5a5a",
  lineBench: "#7d8574",
  /** A notification's icon tile, by its kind. Never lime; the icon and the kind's word carry it too. */
  kindChallenge: "#ff7a45",
  kindBooking: "#34b7ff",
  kindMatch: "#2ec4b6",
  kindOutcome: "#a78bfa",
  kindElo: "#3ddc97",
  kindDivision: "#f58ac2",
  kindTeam: "#ffb200",
  kindTournament: "#e0b98a",
  kindOther: "#7d8574",
  /** A player card's face and the dashed outline of an empty position. */
  cardFace: "#1c231d",
  cardEmptyEdge: "rgba(255, 255, 255, 0.32)",
  /** A Division badge: the disc behind the ball, and a panel still to earn, full size and small. */
  badgeDisc: "#0c110d",
  badgeEmpty: "#1a211c",
  badgeEmptyEdge: "rgba(255, 255, 255, 0.2)",
  badgeEmptyFlat: "rgba(255, 255, 255, 0.17)",
  /** The light that crosses a new badge once: its brightest line, and its clear edges. */
  badgeShine: "rgba(255, 255, 255, 0.5)",
  badgeShineEdge: "rgba(255, 255, 255, 0)",
  /** The seam of light between the old metal and the new, as it spreads over the ball. */
  badgeSeam: "#ffffff",
  /** A QR code: dark on white, as cameras expect, whatever the theme. */
  qrDark: "#0A0F0A",
  qrLight: "#ffffff",
} as const;

/** Google's sign-in button in its light theme, as Google's branding rules give it. Not ours to change. */
export const googleButton = {
  fill: "#ffffff",
  stroke: "#747775",
  text: "#1f1f1f",
} as const;

/**
 * Team crests: the top and bottom of each gradient. A Team's id picks one. None is lime, because
 * lime is kept for the one primary action.
 */
export const crestPalette = [
  ["#2b5f8a", "#173550"],
  ["#8a2b3c", "#4d1622"],
  ["#5e3f8f", "#33214f"],
  ["#2b7a6a", "#16443b"],
  ["#946022", "#4f3311"],
  ["#3f4f63", "#222c38"],
  ["#7a2b74", "#431640"],
  ["#2c6b38", "#173c1f"],
] as const;

/**
 * The metal of a Division's badge, by level from 1 to 6: grey, bronze, silver, gold, teal and
 * blue-violet, each from its highlight to its deepest shade. None is lime, because lime is kept for
 * the one primary action.
 */
export const divisionPalette = {
  1: { highlight: "#b9c2ca", light: "#86919c", mid: "#5f6a75", dark: "#3d464f", deep: "#22282e" },
  2: { highlight: "#ffd6b3", light: "#e2965b", mid: "#b56737", dark: "#7b3f1f", deep: "#43200f" },
  3: { highlight: "#ffffff", light: "#e3eaf0", mid: "#b0bcc7", dark: "#76838f", deep: "#3f4953" },
  4: { highlight: "#fff4c9", light: "#ffd45c", mid: "#e6a520", dark: "#a26a0c", deep: "#543504" },
  5: { highlight: "#efffff", light: "#a5eef0", mid: "#4fc0c8", dark: "#217c85", deep: "#0d4047" },
  6: { highlight: "#ffffff", light: "#d3dbff", mid: "#93a2ff", dark: "#5459dc", deep: "#29256f" },
} as const;

export const motion = { fast: 120, base: 200, slow: 360 } as const;

/**
 * Marketing layer for the public site (`apps/landing`, spec #92).
 * Same Stadium-at-Night identity, scaled up for full-bleed editorial sections and scroll-driven motion.
 * Web-only values: font stacks are CSS family names, not the React Native font ids in `typography.family`.
 * Kept out of the `theme` and `tokens` aggregates so the mobile and dashboard themes don't carry them.
 */
export const marketing = {
  fontFamily: {
    display: '"Barlow Condensed", "Arial Narrow", system-ui, sans-serif',
    body: '"Inter Variable", "Inter", system-ui, -apple-system, sans-serif',
    stats: '"JetBrains Mono Variable", "JetBrains Mono", ui-monospace, monospace',
  },
  /**
   * Fluid display sizes: `min` at a 360px viewport, `max` at 1440px and wider. Always uppercase.
   * Line heights leave room for French capital accents (É, À), which collide with the line above when tighter.
   */
  display: {
    hero: { min: 60, max: 168, lineHeight: 0.96, letterSpacingEm: -0.02, fontWeight: "800" as const },
    section: { min: 44, max: 104, lineHeight: 0.98, letterSpacingEm: -0.015, fontWeight: "800" as const },
    pull: { min: 30, max: 60, lineHeight: 1, letterSpacingEm: -0.01, fontWeight: "700" as const },
    stat: { min: 40, max: 96, lineHeight: 1, letterSpacingEm: -0.04, fontWeight: "700" as const },
  },
  body: {
    lead: { min: 17, max: 22, lineHeight: 1.45 },
    base: { min: 15, max: 17, lineHeight: 1.6 },
    overline: { fontSize: 12, letterSpacingEm: 0.16, fontWeight: "600" as const },
  },
  layout: {
    viewportMin: 360,
    viewportMax: 1440,
    containerMax: 1320,
    gutterMobile: 16,
    gutterDesktop: 48,
    sectionYMobile: 96,
    sectionYDesktop: 176,
    navH: 64,
  },
  motion: {
    /** Cubic-bezier control points, usable by both CSS and the `motion` library. */
    ease: {
      out: [0.16, 1, 0.3, 1] as const,
      inOut: [0.65, 0, 0.35, 1] as const,
      scrub: [0.22, 1, 0.36, 1] as const,
    },
    /** Milliseconds. `fade` is the plain opacity fade used when the visitor prefers reduced motion. */
    duration: { hover: 280, reveal: 900, revealStagger: 60, sceneFade: 600, preloader: 1800, fade: 400 },
    scroll: {
      /** Smooth-scroll interpolation factor per frame (lower is heavier). */
      lerp: 0.1,
      /** Scroll distance, in viewport heights, that one pinned scene occupies. */
      sceneLengthVh: 120,
      /** Share of the element that must be visible before a reveal starts. */
      revealThreshold: 0.2,
      /** Scroll movement, in px, the nav ignores before it hides or returns. */
      navTolerance: 8,
      /**
       * How far each screen in the app scatter drifts while it crosses the viewport, as a share of
       * the viewport height. Mixed depths, one of them negative, make the screens read as a scatter.
       */
      parallaxDepths: [0.16, -0.1, 0.12] as const,
    },
  },
  /** The live 3D match behind the home page, and the still images that replace it. */
  scene: {
    /** How dark the veil is (0 to 1) where the copy sits; it clears towards the open side of the scene. */
    scrimOpacity: 0.86,
    /** The two greens of the mown stripes, lit by the floodlights. */
    turf: ["#2c4a1d", "#3d6227"] as const,
    /** What each side wears. `trim` is collar, cuffs, sock bands, wordmark and number. */
    kits: {
      home: { shirt: "#c3f400", shorts: "#0e120e", trim: "#0e120e" },
      away: { shirt: "#f3f5f1", shorts: "#f3f5f1", trim: "#0a6b3c" },
      homeKeeper: { shirt: "#ff7a1a", shorts: "#ff7a1a", trim: "#1a1206" },
      awayKeeper: { shirt: "#34b7ff", shorts: "#0c2b40", trim: "#06141f" },
      referee: { shirt: "#1b1e22", shorts: "#1b1e22", trim: "#d8dcd6" },
    },
    /** The stands: concrete, the two seat colours, and the roof's steel. */
    stadium: { concrete: "#434a45", seat: "#143a22", seatAccent: "#4c6410", steel: "#737c77" },
    /** Clothes in the crowd, home colours first. */
    crowd: ["#c3f400", "#c3f400", "#9cc400", "#d9ddd5", "#d9ddd5", "#1f2a22", "#23262b", "#2b3a4d", "#5a2326", "#8d7f66", "#0a5a34", "#4a5148"] as const,
    /** The floodlights, and the night sky's fill light from above and below. */
    light: { flood: "#f4f8ff", sky: "#9fb6d8", ground: "#1e3a1f", haze: "#0c1512" },
    /** The widest vertical field of view the camera opens to on a narrow screen, in degrees. */
    maxFov: 60,
    /** Share of one scene's scroll length the camera spends moving to the next scene. */
    cameraTravelShare: 0.56,
    /** How tightly the camera follows the scroll, per second (higher is tighter). */
    cameraDamping: 4,
    /** Viewport width / height the scenes are framed for; narrower viewports open the lens. */
    designAspect: 1.6,
  },
  /** `cycleMs` is one loop of the grain's flicker. */
  grain: { opacity: 0.06, tileSize: 180, cycleMs: 600 },
  glow: {
    floodlight: "radial-gradient(60% 50% at 50% 0%, rgba(195, 244, 0, 0.16) 0%, rgba(195, 244, 0, 0) 70%)",
    lime: "0 0 40px rgba(195, 244, 0, 0.35)",
    limeSoft: "0 0 80px rgba(195, 244, 0, 0.14)",
  },
} as const;

export const theme = { colors, gradients, tiers, typography, spacing, radii, shadows, motion } as const;
export type Theme = typeof theme;

// Aggregate tokens
export const tokens = { colors, gradients, tiers, typography, spacing, radii, shadows, motion } as const;
