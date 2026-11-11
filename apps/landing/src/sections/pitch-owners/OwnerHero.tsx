import { OwnerContact } from "@/components/cta/OwnerContact";
import { Reveal } from "@/components/motion/Reveal";
import { SplitHeadline } from "@/components/motion/SplitHeadline";
import { useI18n } from "@/i18n";
import { DashboardPreview } from "./DashboardPreview";

/** Opens the Pitch Owner page: the promise, the contact call to action and the dashboard preview. */
export function OwnerHero() {
  const { t } = useI18n();
  const copy = t.pitchOwners.hero;

  return (
    <section className="owner-hero container" aria-labelledby="owner-hero-title">
      <Reveal as="p" className="overline">
        {copy.overline}
      </Reveal>
      <SplitHeadline
        as="h1"
        id="owner-hero-title"
        className="display-section"
        text={copy.headline}
      />
      <Reveal as="p" className="lead" index={4}>
        {copy.lead}
      </Reveal>
      <Reveal className="owner-hero__actions" index={6}>
        <OwnerContact />
        <a className="text-link" href="#benefits">
          {copy.benefitsLink}
        </a>
      </Reveal>
      <DashboardPreview />
    </section>
  );
}
