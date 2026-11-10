import "@/styles/home.css";

import { AppShowcase } from "@/sections/home/AppShowcase";
import { FairPlay } from "@/sections/home/FairPlay";
import { FinalCta } from "@/sections/home/FinalCta";
import { FormatsStrip } from "@/sections/home/FormatsStrip";
import { Hero } from "@/sections/home/Hero";
import { Loop } from "@/sections/home/Loop";
import { OwnerPanel } from "@/sections/home/OwnerPanel";

/** The home page. The 3D Pitch arrives in slice [8.4]. The nav, footer and motion layer are in `App`. */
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
