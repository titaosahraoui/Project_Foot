import { SectionHeader } from "@/components/layout/SectionHeader";
import { Reveal } from "@/components/motion/Reveal";
import { useI18n } from "@/i18n";

/** The four things the dashboard gives a Pitch Owner. */
export function Benefits() {
  const { t } = useI18n();
  const copy = t.pitchOwners.benefits;

  return (
    <section id="benefits" className="section container" aria-labelledby="benefits-title">
      <SectionHeader id="benefits-title" overline={copy.overline} headline={copy.headline} />
      <ul className="benefit-grid">
        {copy.items.map((item, index) => (
          <Reveal as="li" key={item.title} className="card" index={index * 2}>
            <h3 className="display-pull">{item.title}</h3>
            <p>{item.body}</p>
          </Reveal>
        ))}
      </ul>
    </section>
  );
}
