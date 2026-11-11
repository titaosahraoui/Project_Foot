import "@/styles/home.css";

import { PitchBackdrop } from "@/components/scene/PitchBackdrop";
import { AppShowcase } from "@/sections/home/AppShowcase";
import { FairPlay } from "@/sections/home/FairPlay";
import { FinalCta } from "@/sections/home/FinalCta";
import { FormatsStrip } from "@/sections/home/FormatsStrip";
import { Hero } from "@/sections/home/Hero";
import { Loop } from "@/sections/home/Loop";
import { OwnerPanel } from "@/sections/home/OwnerPanel";

/**
 * The home page. The Pitch scene sits behind the hero and the loop, and the loop's scroll moves it
 * through its scenes. The nav, footer and motion layer are in `App`.
 */
export function HomePage() {
  return (
    <main id="main" className="page">
      <div className="journey">
        <PitchBackdrop trackId="loop" />
        <Hero />
        <Loop />
      </div>
      <AppShowcase />
      <FairPlay />
      <FormatsStrip />
      <OwnerPanel />
      <FinalCta />
    </main>
  );
}
