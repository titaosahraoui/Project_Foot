import { SectionHeader } from "@/components/layout/SectionHeader";
import { Reveal } from "@/components/motion/Reveal";
import { useI18n } from "@/i18n";

/** How a Pitch Owner gets an account: FootConnect creates it (ADR 0002), so there is no sign-up. */
export function AccessStrip() {
  const { t } = useI18n();
  const copy = t.pitchOwners.access;

  return (
    <section id="access" className="section container" aria-labelledby="access-title">
      <SectionHeader
        id="access-title"
        overline={copy.overline}
        headline={copy.headline}
        lead={copy.lead}
      />
      <ol className="access-steps">
        {copy.steps.map((step, index) => (
          <Reveal as="li" key={step.title} className="access-step" index={index * 2}>
            <span className="access-step__number" aria-hidden="true">
              {String(index + 1).padStart(2, "0")}
            </span>
            <h3 className="display-pull">{step.title}</h3>
            <p>{step.body}</p>
          </Reveal>
        ))}
      </ol>
    </section>
  );
}
