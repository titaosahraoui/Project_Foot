import { useI18n } from "@/i18n";
import { Link } from "@/lib/router";
import { pathFor } from "@/lib/routes";

/** Placeholder for slice [8.1]. The full page arrives in [8.5]. */
export function PitchOwnersPage() {
  const { locale, t } = useI18n();

  return (
    <main id="main" className="page">
      <section className="hero container">
        <p className="overline">{t.pitchOwners.overline}</p>
        <h1 className="display-section">{t.pitchOwners.headline}</h1>
        <p className="lead">{t.pitchOwners.lead}</p>
        <p className="lead lead--muted">{t.pitchOwners.access}</p>
      </section>
      <section className="container owner-prompt">
        <Link to={pathFor("home", locale)} className="text-link">
          {t.pitchOwners.backLink}
        </Link>
      </section>
    </main>
  );
}
