import "@/styles/legal.css";

import { ContactByEmail } from "@/components/cta/ContactByEmail";
import { LegalSections } from "@/components/layout/LegalSections";
import { useI18n } from "@/i18n";
import { Link } from "@/lib/router";
import { pathFor } from "@/lib/routes";

/**
 * The privacy policy. It has to match what the API stores and what deleting an account keeps
 * (`apps/api/prisma/schema.prisma`, ADR 0008), and the owner approves every change to it.
 */
export function PrivacyPage() {
  const { locale, t } = useI18n();
  const copy = t.privacy;

  return (
    <main id="main" className="page legal container">
      <header className="legal__header">
        <h1 className="display-section">{copy.headline}</h1>
        <p className="lead">{copy.lead}</p>
        <p className="legal__updated">{copy.updated}</p>
      </header>
      <LegalSections sections={copy.sections} />
      <section className="legal__section">
        <h2 className="display-pull">{copy.contact.title}</h2>
        <p>{copy.contact.body}</p>
        <ContactByEmail subject={copy.contact.subject} />
        <p>
          <Link to={pathFor("deleteAccount", locale)} className="text-link">
            {t.deleteAccount.headline}
          </Link>
        </p>
      </section>
    </main>
  );
}
