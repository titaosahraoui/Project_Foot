/**
 * Scroll-progress maths for the motion layer. Pure: every function takes measured numbers and returns
 * numbers, so the components only measure the page and apply the result.
 */

/** Where an element sits in the document: distance from the top of the page, and its height, in px. */
export type Box = { top: number; height: number };

/** The scroll position for one animation frame, in px. */
export type Frame = { scrollY: number; viewportHeight: number };

export function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

/**
 * Progress through a pinned section: 0 when its top reaches the top of the viewport, 1 when its bottom
 * reaches the bottom of the viewport. In between, the section's sticky stage stays in place.
 */
export function pinProgress(box: Box, frame: Frame): number {
  const scrolled = frame.scrollY - box.top;
  const distance = box.height - frame.viewportHeight;
  if (distance <= 0) return scrolled >= 0 ? 1 : 0;
  return clamp01(scrolled / distance);
}

/** The scene showing at `progress` when a pinned section is split into `count` equal scenes. */
export function sceneAt(progress: number, count: number): number {
  if (count <= 0) return 0;
  return Math.min(count - 1, Math.floor(clamp01(progress) * count));
}

/**
 * Progress of an element crossing the viewport: 0 as its top enters at the bottom edge, 0.5 when it is
 * centred, 1 as its bottom leaves through the top edge.
 */
export function viewProgress(box: Box, frame: Frame): number {
  const travelled = frame.scrollY + frame.viewportHeight - box.top;
  return clamp01(travelled / (frame.viewportHeight + box.height));
}

/**
 * Vertical offset, in px, for a parallax layer at `progress` across the viewport. The layer travels
 * `depth` px in total and sits at its natural position when centred. A negative depth lags instead.
 */
export function parallaxShift(progress: number, depth: number): number {
  return (0.5 - progress) * depth;
}

/** Index of the box whose centre is closest to the centre of the viewport. Ties keep the earlier box. */
export function nearestToCentre(boxes: readonly Box[], frame: Frame): number {
  const centre = frame.scrollY + frame.viewportHeight / 2;
  let nearest = 0;
  let shortest = Infinity;
  boxes.forEach((box, index) => {
    const distance = Math.abs(box.top + box.height / 2 - centre);
    if (distance < shortest) {
      shortest = distance;
      nearest = index;
    }
  });
  return nearest;
}

/** The hide-on-scroll nav: whether it is hidden, and the scroll position its last decision was made at. */
export type NavState = { hidden: boolean; anchorY: number };

/**
 * The nav's state after the page scrolls to `scrollY`. It hides on the way down, returns on the way
 * up, and always shows inside `topZone` px of the top. Movement is measured from the last decision,
 * not the last frame, so a slow scroll adds up; less than `tolerance` px of it changes nothing.
 */
export function navStep(
  state: NavState,
  scrollY: number,
  options: { topZone: number; tolerance: number },
): NavState {
  if (scrollY <= options.topZone) return { hidden: false, anchorY: scrollY };
  const moved = scrollY - state.anchorY;
  if (Math.abs(moved) < options.tolerance) return state;
  return { hidden: moved > 0, anchorY: scrollY };
}
