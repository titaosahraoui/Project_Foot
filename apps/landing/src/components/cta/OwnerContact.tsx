import { useI18n } from "@/i18n";
import { ownerContactLinks, siteConfig } from "@/lib/config";

/**
 * The Pitch Owner call to action: WhatsApp as the primary button and email as the secondary one.
 * There is no sign-up form, because FootConnect creates Pitch Owner accounts (ADR 0002).
 */
export function OwnerContact() {
  const { t } = useI18n();
  const copy = t.pitchOwners.contact;
  const links = ownerContactLinks(siteConfig, copy);

  if (links.length === 0) {
    return <p className="pill pill--outline">{copy.unavailable}</p>;
  }

  return (
    <ul className="owner-contact">
      {links.map((link, index) => (
        <li key={link.channel}>
          <a
            className={`button ${index === 0 ? "button--brand" : "button--outline"}`}
            href={link.href}
            {...(link.channel === "whatsapp" && { target: "_blank", rel: "noopener noreferrer" })}
          >
            {copy[link.channel]}
          </a>
        </li>
      ))}
    </ul>
  );
}
