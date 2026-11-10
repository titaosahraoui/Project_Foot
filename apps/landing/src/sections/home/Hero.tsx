import { PlayerCta } from "@/components/cta/PlayerCta";
import { Reveal } from "@/components/motion/Reveal";
import { SplitHeadline } from "@/components/motion/SplitHeadline";
import { useI18n } from "@/i18n";

export function Hero() {
  const { t } = useI18n();
  const copy = t.home.hero;

  return (
    <section className="home-hero container" aria-labelledby="hero-title">
      <Reveal as="p" className="overline">
        {copy.overline}
      </Reveal>
      <SplitHeadline as="h1" id="hero-title" className="display-hero" text={copy.headline} />
      <Reveal as="p" className="lead" index={4}>
        {copy.lead}
      </Reveal>
      <Reveal className="home-hero__actions" index={6}>
        <PlayerCta />
        <a className="text-link" href="#loop">
          {copy.howLink}
        </a>
      </Reveal>
    </section>
  );
}
