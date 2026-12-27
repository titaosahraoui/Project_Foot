import "@/styles/legal.css";

import { ContactByEmail } from "@/components/cta/ContactByEmail";
import { LegalSections } from "@/components/layout/LegalSections";
import { useI18n } from "@/i18n";
import { Link } from "@/lib/router";
import { pathFor } from "@/lib/routes";

/** How a Player deletes their account, in the app or by writing to us. The app stores link here. */
export function DeleteAccountPage() {
  const { locale, t } = useI18n();
  const copy = t.deleteAccount;

  return (
    <main id="main" className="page legal container">
      <header className="legal__header">
        <h1 className="display-section">{copy.headline}</h1>
        <p className="lead">{copy.lead}</p>
      </header>
      <section className="legal__section">
        <h2 className="display-pull">{copy.inApp.title}</h2>
        <ol>
          {copy.inApp.steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
        <p>{copy.inApp.note}</p>
      </section>
      <section className="legal__section">
        <h2 className="display-pull">{copy.withoutApp.title}</h2>
        <p>{copy.withoutApp.body}</p>
        <ContactByEmail subject={copy.withoutApp.subject} />
      </section>
      <LegalSections sections={copy.sections} />
      <p>
        <Link to={pathFor("privacy", locale)} className="text-link">
          {t.privacy.headline}
        </Link>
      </p>
    </main>
  );
}
