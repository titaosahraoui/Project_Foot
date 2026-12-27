import { useI18n } from "@/i18n";
import { siteConfig } from "@/lib/config";

/** The contact address as a link, or a line saying it isn't published yet. Never an empty link. */
export function ContactByEmail({ subject }: { subject: string }) {
  const { t } = useI18n();
  const { contactEmail } = siteConfig;

  if (!contactEmail) return <p className="legal__pending">{t.contactPending}</p>;

  return (
    <p>
      <a className="text-link" href={`mailto:${contactEmail}?subject=${encodeURIComponent(subject)}`}>
        {contactEmail}
      </a>
    </p>
  );
}
