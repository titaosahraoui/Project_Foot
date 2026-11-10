import { useI18n } from "@/i18n";
import { Link } from "@/lib/router";
import { pathFor } from "@/lib/routes";

export function NotFoundPage() {
  const { locale, t } = useI18n();

  return (
    <main id="main" className="page">
      <section className="hero container">
        <h1 className="display-section">{t.notFound.headline}</h1>
        <p className="lead">{t.notFound.lead}</p>
        <Link to={pathFor("home", locale)} className="text-link">
          {t.notFound.homeLink}
        </Link>
      </section>
    </main>
  );
}
