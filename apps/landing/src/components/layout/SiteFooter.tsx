import { useI18n } from "@/i18n";

export function SiteFooter() {
  const { t } = useI18n();

  return (
    <footer className="site-footer">
      <span className="site-footer__tagline">{t.footer.tagline}</span>
      <span className="overline">{t.footer.underConstruction}</span>
    </footer>
  );
}
