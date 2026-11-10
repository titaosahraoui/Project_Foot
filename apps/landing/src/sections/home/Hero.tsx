import { PlayerCta } from "@/components/cta/PlayerCta";
import { useI18n } from "@/i18n";

export function Hero() {
  const { t } = useI18n();
  const copy = t.home.hero;

  return (
    <section className="home-hero container" aria-labelledby="hero-title">
      <p className="overline">{copy.overline}</p>
      <h1 id="hero-title" className="display-hero">
        {copy.headline}
      </h1>
      <p className="lead">{copy.lead}</p>
      <PlayerCta />
      <a className="text-link" href="#loop">
        {copy.howLink}
      </a>
    </section>
  );
}
