import { Reveal } from "@/components/motion/Reveal";
import { SplitHeadline } from "@/components/motion/SplitHeadline";
import { useI18n } from "@/i18n";
import { Link } from "@/lib/router";
import { pathFor } from "@/lib/routes";

/** The "Own a Pitch?" panel that sends Pitch Owners to their page. */
export function OwnerPanel() {
  const { locale, t } = useI18n();
  const copy = t.home.owners;

  return (
    <section id="owners" className="section container" aria-labelledby="owners-title">
      <div className="owner-panel">
        <div className="owner-panel__intro">
          <p className="overline">{copy.overline}</p>
          <SplitHeadline
            as="h2"
            id="owners-title"
            className="display-section"
            text={copy.headline}
          />
        </div>
        <Reveal className="owner-panel__body" index={4}>
          <ul className="owner-panel__points">
            {copy.points.map((point) => (
              <li key={point}>{point}</li>
            ))}
          </ul>
          <Link to={pathFor("pitchOwners", locale)} className="button button--outline">
            {copy.link}
          </Link>
        </Reveal>
      </div>
    </section>
  );
}
