import { marketing } from "@footconnect/ui";
import { useEffect, useRef } from "react";

/** One tile of white noise as a data URL. Drawn once; the stylesheet repeats it across the screen. */
function noiseTile(size: number): string | null {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) return null;

  const image = context.createImageData(size, size);
  for (let offset = 0; offset < image.data.length; offset += 4) {
    image.data[offset] = 255;
    image.data[offset + 1] = 255;
    image.data[offset + 2] = 255;
    image.data[offset + 3] = Math.random() * 255;
  }
  context.putImageData(image, 0, 0);
  return canvas.toDataURL("image/png");
}

/** Film grain over the whole page. Decorative, and it never intercepts pointer input. */
export function GrainOverlay() {
  const ref = useRef<HTMLDivElement>(null);

  // Drawn once the browser is idle: the grain is the last thing the page needs.
  useEffect(() => {
    const draw = () => {
      const tile = noiseTile(marketing.grain.tileSize);
      if (tile && ref.current) ref.current.style.backgroundImage = `url(${tile})`;
    };
    // Safari has no `requestIdleCallback`.
    if (typeof requestIdleCallback !== "function") {
      const timer = setTimeout(draw, 200);
      return () => clearTimeout(timer);
    }
    const handle = requestIdleCallback(draw);
    return () => cancelIdleCallback(handle);
  }, []);

  return <div ref={ref} className="grain" aria-hidden="true" />;
}
