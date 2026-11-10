import type { Box, Frame } from "@/lib/scrollProgress";

/**
 * One scroll loop for the whole page. Every scroll-driven component subscribes here, so the page has a
 * single passive scroll listener and does its work once per animation frame.
 *
 * A frame runs in two passes: `measure` reads layout (only after a resize, never while scrolling), then
 * `update` writes styles from the cached boxes. Keeping reads out of the scroll path is what keeps
 * scrolling smooth on mid-range phones.
 */
export type ScrollSubscriber = {
  /** Read and cache layout. Called on subscribe and whenever the page is resized. */
  measure?: () => void;
  /** Apply the frame. Must not read layout. */
  update: (frame: Frame) => void;
};

const subscribers = new Set<ScrollSubscriber>();
let pendingFrame = 0;
let needsMeasure = true;
let resizeObserver: ResizeObserver | null = null;

function run(): void {
  pendingFrame = 0;
  if (needsMeasure) {
    needsMeasure = false;
    subscribers.forEach((subscriber) => subscriber.measure?.());
  }
  const frame: Frame = { scrollY: window.scrollY, viewportHeight: window.innerHeight };
  subscribers.forEach((subscriber) => subscriber.update(frame));
}

function schedule(): void {
  if (!pendingFrame) pendingFrame = requestAnimationFrame(run);
}

function invalidate(): void {
  needsMeasure = true;
  schedule();
}

function attach(): void {
  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", invalidate);
  // The page's height changes when fonts load or content reflows, which moves every box below it.
  resizeObserver = new ResizeObserver(invalidate);
  resizeObserver.observe(document.body);
}

function detach(): void {
  window.removeEventListener("scroll", schedule);
  window.removeEventListener("resize", invalidate);
  resizeObserver?.disconnect();
  resizeObserver = null;
  cancelAnimationFrame(pendingFrame);
  pendingFrame = 0;
}

/** Subscribes to the scroll loop and returns the unsubscribe function. */
export function subscribeScroll(subscriber: ScrollSubscriber): () => void {
  if (subscribers.size === 0) attach();
  subscribers.add(subscriber);
  invalidate();
  return () => {
    subscribers.delete(subscriber);
    if (subscribers.size === 0) detach();
  };
}

/** Where an element sits in the document. Measure elements that are never transformed themselves. */
export function documentBox(element: Element): Box {
  const rect = element.getBoundingClientRect();
  return { top: rect.top + window.scrollY, height: rect.height };
}
