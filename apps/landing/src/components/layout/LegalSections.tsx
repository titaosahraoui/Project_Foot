import type { LegalSection } from "@/i18n/en";

/** The headed sections of a page that is read rather than looked at, such as the privacy policy. */
export function LegalSections({ sections }: { sections: LegalSection[] }) {
  return sections.map((section) => (
    <section key={section.title} className="legal__section">
      <h2 className="display-pull">{section.title}</h2>
      <p>{section.body}</p>
      {section.points.length > 0 && (
        <ul>
          {section.points.map((point) => (
            <li key={point}>{point}</li>
          ))}
        </ul>
      )}
    </section>
  ));
}
