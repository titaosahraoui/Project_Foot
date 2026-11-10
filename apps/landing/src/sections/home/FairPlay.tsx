import { SectionHeader } from "@/components/layout/SectionHeader";
import { Reveal } from "@/components/motion/Reveal";
import { useI18n } from "@/i18n";

export function FairPlay() {
  const { t } = useI18n();
  const copy = t.home.fairPlay;

  return (
    <section id="fair-play" className="section container" aria-labelledby="fair-play-title">
      <SectionHeader id="fair-play-title" overline={copy.overline} headline={copy.headline} />
      <ul className="card-grid">
        {copy.points.map((point, index) => (
          <Reveal as="li" key={point.title} className="card" index={index * 2}>
            <h3 className="display-pull">{point.title}</h3>
            <p>{point.body}</p>
          </Reveal>
        ))}
      </ul>
    </section>
  );
}
