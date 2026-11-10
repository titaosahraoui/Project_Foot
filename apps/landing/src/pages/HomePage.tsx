import "@/styles/home.css";

import { AppShowcase } from "@/sections/home/AppShowcase";
import { FairPlay } from "@/sections/home/FairPlay";
import { FinalCta } from "@/sections/home/FinalCta";
import { FormatsStrip } from "@/sections/home/FormatsStrip";
import { Hero } from "@/sections/home/Hero";
import { Loop } from "@/sections/home/Loop";
import { OwnerPanel } from "@/sections/home/OwnerPanel";

/** The home page, static: motion arrives in slice [8.3] and the 3D Pitch in [8.4]. The footer is in `App`. */
export function HomePage() {
  return (
    <main id="main" className="page">
      <Hero />
      <Loop />
      <AppShowcase />
      <FairPlay />
      <FormatsStrip />
      <OwnerPanel />
      <FinalCta />
    </main>
  );
}
