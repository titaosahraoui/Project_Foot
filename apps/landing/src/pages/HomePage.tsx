import { useI18n } from "@/i18n";
import { Link } from "@/lib/router";
import { pathFor } from "@/lib/routes";

/** Placeholder for slice [8.1]. The eight sections arrive in [8.2]. */
export function HomePage() {
  const { locale, t } = useI18n();

  return (
    <main className="page">
      <section className="hero container">
        <p className="overline">{t.home.overline}</p>
        <h1 className="display-hero">{t.home.headline}</h1>
        <p className="lead">{t.home.lead}</p>
        <p className="pill pill--brand">{t.home.comingSoon}</p>
      </section>
      <section className="container owner-prompt">
        <p className="overline">{t.home.ownerPrompt}</p>
        <Link to={pathFor("pitchOwners", locale)} className="text-link">
          {t.home.ownerLink}
        </Link>
      </section>
    </main>
  );
}
