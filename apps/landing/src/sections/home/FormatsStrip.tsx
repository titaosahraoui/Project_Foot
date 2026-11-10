import { SectionHeader } from "@/components/layout/SectionHeader";
import { Reveal } from "@/components/motion/Reveal";
import { useI18n } from "@/i18n";

export function FormatsStrip() {
  const { t } = useI18n();
  const copy = t.home.formats;

  return (
    <section id="formats" className="section container" aria-labelledby="formats-title">
      <SectionHeader id="formats-title" overline={copy.overline} headline={copy.headline} />
      <ul className="formats">
        {copy.items.map((item, index) => (
          <Reveal as="li" key={item.format} className="format" index={index * 2}>
            <p className="format__name">{item.name}</p>
            <p className="format__value">{item.format}</p>
            <p className="overline">{copy.exampleLabel}</p>
            <p className="format__example">{item.example}</p>
          </Reveal>
        ))}
      </ul>
      <p className="section-note">{copy.note}</p>
    </section>
  );
}
