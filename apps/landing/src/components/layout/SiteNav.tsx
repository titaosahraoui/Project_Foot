import { useI18n } from "@/i18n";
import { Link } from "@/lib/router";
import { pathFor, type PageId } from "@/lib/routes";
import { LanguageSwitch } from "./LanguageSwitch";

export function SiteNav({ page }: { page: PageId | null }) {
  const { locale, t } = useI18n();
  const links: Array<{ page: PageId; label: string }> = [
    { page: "home", label: t.nav.home },
    { page: "pitchOwners", label: t.nav.pitchOwners },
  ];

  return (
    <header className="site-nav">
      <a className="skip-link" href="#main">
        {t.nav.skipToContent}
      </a>
      <Link to={pathFor("home", locale)} className="site-nav__brand" aria-label={t.nav.homeAria}>
        <img src="/logo-mark.svg" alt="" width={32} height={32} />
        <span>FootConnect</span>
      </Link>
      <nav className="site-nav__links" aria-label={t.nav.mainAria}>
        {links.map((link) => (
          <Link
            key={link.page}
            to={pathFor(link.page, locale)}
            className="site-nav__link"
            aria-current={link.page === page ? "page" : undefined}
          >
            {link.label}
          </Link>
        ))}
      </nav>
      <LanguageSwitch page={page ?? "home"} />
    </header>
  );
}
