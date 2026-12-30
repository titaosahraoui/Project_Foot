import { useI18n } from "@/i18n";
import { Link, useHash } from "@/lib/router";
import { LOCALES, switchLocale, type PageId } from "@/lib/routes";

/** Links to the current page in each language. The choice is carried by the URL, never auto-detected. */
export function LanguageSwitch({ page }: { page: PageId }) {
  const { locale, t } = useI18n();
  const hash = useHash();
  // On the Join page this is the Team code, which has to come along.
  const suffix = page === "join" && hash ? hash : "";

  return (
    <div className="language-switch" role="group" aria-label={t.nav.languageSwitch}>
      {LOCALES.map((option) => (
        <Link
          key={option}
          to={`${switchLocale({ locale, page }, option)}${suffix}`}
          className="language-switch__option"
          aria-current={option === locale ? "true" : undefined}
          hrefLang={option}
          lang={option}
        >
          {option.toUpperCase()}
        </Link>
      ))}
    </div>
  );
}
