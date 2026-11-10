import { PlayerCta } from "@/components/cta/PlayerCta";
import { Reveal } from "@/components/motion/Reveal";
import { SplitHeadline } from "@/components/motion/SplitHeadline";
import { useI18n } from "@/i18n";

export function FinalCta() {
  const { t } = useI18n();
  const copy = t.home.finalCta;

  return (
    <section id="join" className="section final-cta container" aria-labelledby="join-title">
      <SplitHeadline as="h2" id="join-title" className="display-hero" text={copy.headline} />
      <Reveal as="p" className="lead" index={3}>
        {copy.lead}
      </Reveal>
      <Reveal className="final-cta__actions" index={5}>
        <PlayerCta />
      </Reveal>
    </section>
  );
}
