import { OwnerContact } from "@/components/cta/OwnerContact";
import { Reveal } from "@/components/motion/Reveal";
import { SplitHeadline } from "@/components/motion/SplitHeadline";
import { useI18n } from "@/i18n";

/** The closing contact call to action of the Pitch Owner page. */
export function OwnerCta() {
  const { t } = useI18n();
  const copy = t.pitchOwners.contact;

  return (
    <section id="contact" className="section owner-cta container" aria-labelledby="contact-title">
      <SplitHeadline as="h2" id="contact-title" className="display-hero" text={copy.headline} />
      <Reveal as="p" className="lead" index={3}>
        {copy.lead}
      </Reveal>
      <Reveal index={5}>
        <OwnerContact />
      </Reveal>
    </section>
  );
}
