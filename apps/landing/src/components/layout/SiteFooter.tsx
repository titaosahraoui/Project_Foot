import { useI18n } from "@/i18n";
import { siteConfig } from "@/lib/config";
import { Link } from "@/lib/router";
import { pathFor } from "@/lib/routes";

export function SiteFooter() {
  const { locale, t } = useI18n();
  const { contactEmail } = siteConfig;

  return (
    <footer className="site-footer">
      <div className="site-footer__inner container">
        <div className="site-footer__brand">
          <p className="site-footer__name">
            <img src="/logo-mark.svg" alt="" width={28} height={28} />
            FootConnect
          </p>
          <p>{t.footer.description}</p>
        </div>
        <nav className="site-footer__links" aria-label={t.footer.navAria}>
          <Link to={pathFor("home", locale)} className="site-footer__link">
            {t.nav.home}
          </Link>
          <Link to={pathFor("pitchOwners", locale)} className="site-footer__link">
            {t.nav.pitchOwners}
          </Link>
          {contactEmail && (
            <a href={`mailto:${contactEmail}`} className="site-footer__link">
              {t.footer.contact}
            </a>
          )}
        </nav>
        <div className="site-footer__legal">
          <div className="site-footer__links">
            <Link to={pathFor("privacy", locale)} className="site-footer__link">
              {t.privacy.headline}
            </Link>
            <Link to={pathFor("deleteAccount", locale)} className="site-footer__link">
              {t.deleteAccount.headline}
            </Link>
          </div>
          {/* The year is written at build time; it may tick over before the next deploy. */}
          <p suppressHydrationWarning>
            © {new Date().getFullYear()} {t.footer.rights}
          </p>
        </div>
      </div>
    </footer>
  );
}
