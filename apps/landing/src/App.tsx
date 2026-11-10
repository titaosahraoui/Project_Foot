import { useEffect } from "react";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { SiteNav } from "@/components/layout/SiteNav";
import { I18nProvider, messagesFor } from "@/i18n";
import { useRoute } from "@/lib/router";
import { DEFAULT_LOCALE, type PageId } from "@/lib/routes";
import { HomePage } from "@/pages/HomePage";
import { NotFoundPage } from "@/pages/NotFoundPage";
import { PitchOwnersPage } from "@/pages/PitchOwnersPage";

const PAGE_COMPONENTS: Record<PageId, () => React.JSX.Element> = {
  home: HomePage,
  pitchOwners: PitchOwnersPage,
};

export function App() {
  const route = useRoute();
  const locale = route?.locale ?? DEFAULT_LOCALE;
  const page = route?.page ?? null;
  const Page = page ? PAGE_COMPONENTS[page] : NotFoundPage;

  useEffect(() => {
    const { meta } = messagesFor(locale);
    document.documentElement.lang = locale;
    document.title =
      page === "home"
        ? meta.homeTitle
        : page === "pitchOwners"
          ? meta.pitchOwnersTitle
          : meta.notFoundTitle;
  }, [locale, page]);

  return (
    <I18nProvider locale={locale}>
      <SiteNav page={page} />
      <Page />
      <SiteFooter />
    </I18nProvider>
  );
}
