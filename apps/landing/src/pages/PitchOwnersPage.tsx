import "@/styles/pitch-owners.css";

import { AccessStrip } from "@/sections/pitch-owners/AccessStrip";
import { Benefits } from "@/sections/pitch-owners/Benefits";
import { OwnerCta } from "@/sections/pitch-owners/OwnerCta";
import { OwnerHero } from "@/sections/pitch-owners/OwnerHero";

/**
 * The page for Pitch Owners. It is calmer than the home page: no Pitch scene and nothing pinned,
 * only the reveals. Its one action is to contact FootConnect, which creates the account (ADR 0002).
 */
export function PitchOwnersPage() {
  return (
    <main id="main" className="page">
      <OwnerHero />
      <Benefits />
      <AccessStrip />
      <OwnerCta />
    </main>
  );
}
