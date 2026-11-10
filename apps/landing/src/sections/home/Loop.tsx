import { SectionHeader } from "@/components/layout/SectionHeader";
import { useI18n } from "@/i18n";

/** The competitive loop in five steps. Slice [8.3] pins these as scenes. */
export function Loop() {
  const { t } = useI18n();
  const copy = t.home.loop;

  return (
    <section id="loop" className="section container" aria-labelledby="loop-title">
      <SectionHeader id="loop-title" overline={copy.overline} headline={copy.headline} />
      <ol className="loop-steps">
        {copy.steps.map((step, index) => (
          <li key={step.title} className="loop-step">
            <span className="loop-step__number" aria-hidden="true">
              {String(index + 1).padStart(2, "0")}
            </span>
            <h3 className="display-pull">{step.title}</h3>
            <p>{step.body}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
