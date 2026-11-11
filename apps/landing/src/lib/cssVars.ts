import { colors, marketing, radii, typography } from "@footconnect/ui";

/**
 * Turns the shared design tokens into CSS custom properties, so stylesheets never hard-code a value.
 * `@footconnect/ui` stays the single source of truth for the site, the dashboard and the mobile app.
 */

type FluidSize = { min: number; max: number };

/**
 * A `clamp()` that grows linearly from `min` px at the narrowest supported viewport
 * to `max` px at the widest, and holds steady outside that range.
 */
export function fluid({ min, max }: FluidSize, viewportMin: number, viewportMax: number): string {
  const slope = (max - min) / (viewportMax - viewportMin);
  const intercept = min - slope * viewportMin;
  return `clamp(${min}px, ${round(intercept)}px + ${round(slope * 100)}vw, ${max}px)`;
}

export function cubicBezier(points: readonly [number, number, number, number]): string {
  return `cubic-bezier(${points.join(", ")})`;
}

export function buildCssVariables(): Record<string, string> {
  const { layout, display, body, motion, fontFamily, grain, glow, scene } = marketing;
  const size = (value: FluidSize) => fluid(value, layout.viewportMin, layout.viewportMax);

  return {
    // Colour
    "--bg": colors.bgBase,
    "--bg-sunken": colors.bgSunken,
    "--surface": colors.surfaceContainerLow,
    "--surface-raised": colors.surfaceContainerHigh,
    "--text": colors.textPrimary,
    "--text-secondary": colors.textSecondary,
    "--text-muted": colors.textMuted,
    "--text-on-lime": colors.textOnLime,
    "--brand": colors.brand,
    "--accent": colors.accent,
    "--border-subtle": colors.borderSubtle,
    "--border": colors.borderDefault,
    "--border-strong": colors.borderStrong,
    "--border-brand": colors.borderGreen,
    "--error": colors.error,

    // Type
    "--font-display": fontFamily.display,
    "--font-body": fontFamily.body,
    "--font-stats": fontFamily.stats,
    "--fs-hero": size(display.hero),
    "--lh-hero": String(display.hero.lineHeight),
    "--ls-hero": `${display.hero.letterSpacingEm}em`,
    "--fs-section": size(display.section),
    "--lh-section": String(display.section.lineHeight),
    "--ls-section": `${display.section.letterSpacingEm}em`,
    "--fs-pull": size(display.pull),
    "--lh-pull": String(display.pull.lineHeight),
    "--ls-pull": `${display.pull.letterSpacingEm}em`,
    "--fs-stat": size(display.stat),
    "--fs-lead": size(body.lead),
    "--lh-lead": String(body.lead.lineHeight),
    "--fs-body": size(body.base),
    "--lh-body": String(body.base.lineHeight),
    "--fs-title": `${typography.scale.headlineMd.fontSize}px`,
    "--fs-label": `${typography.scale.bodyLg.fontSize}px`,
    "--fs-input": `${typography.scale.bodyMd.fontSize}px`,
    "--fs-small": `${typography.scale.bodySm.fontSize}px`,
    "--fs-micro": `${typography.scale.labelSm.fontSize}px`,
    "--fs-overline": `${body.overline.fontSize}px`,
    "--ls-overline": `${body.overline.letterSpacingEm}em`,

    // Layout
    "--container-max": `${layout.containerMax}px`,
    "--gutter": size({ min: layout.gutterMobile, max: layout.gutterDesktop }),
    "--section-y": size({ min: layout.sectionYMobile, max: layout.sectionYDesktop }),
    "--nav-h": `${layout.navH}px`,
    "--radius-xs": `${radii.xs}px`,
    "--radius-sm": `${radii.sm}px`,
    "--radius-md": `${radii.md}px`,
    "--radius-card": `${radii.lg}px`,
    "--radius-phone": `${radii.xxl}px`,
    "--radius-pill": `${radii.pill}px`,

    // Motion
    "--ease-out": cubicBezier(motion.ease.out),
    "--ease-in-out": cubicBezier(motion.ease.inOut),
    "--dur-hover": `${motion.duration.hover}ms`,
    "--dur-reveal": `${motion.duration.reveal}ms`,
    "--dur-stagger": `${motion.duration.revealStagger}ms`,
    "--dur-scene": `${motion.duration.sceneFade}ms`,
    "--dur-preloader": `${motion.duration.preloader}ms`,
    "--dur-fade": `${motion.duration.fade}ms`,
    "--scene-length": `${motion.scroll.sceneLengthVh}vh`,

    // Atmosphere
    "--grain-opacity": String(grain.opacity),
    "--grain-tile": `${grain.tileSize}px`,
    "--grain-cycle": `${grain.cycleMs}ms`,
    "--glow-floodlight": glow.floodlight,
    "--glow-lime": glow.lime,
    "--glow-lime-soft": glow.limeSoft,
    "--scene-scrim": `${scene.scrimOpacity * 100}%`,
  };
}

/** The `:root { ... }` rule holding every variable, ready for a `<style>` tag. */
export function buildRootCss(): string {
  const declarations = Object.entries(buildCssVariables())
    .map(([name, value]) => `${name}:${value}`)
    .join(";");
  return `:root{${declarations}}`;
}

function round(value: number): number {
  return Math.round(value * 1000) / 1000;
}
