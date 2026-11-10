import { useEffect } from "react";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { SiteNav } from "@/components/layout/SiteNav";
import { MotionProvider } from "@/components/motion/MotionProvider";
import { I18nProvider, messagesFor } from "@/i18n";
import type { Messages } from "@/i18n/en";
import { useRoute } from "@/lib/router";
import type { PageId } from "@/lib/routes";
import { HomePage } from "@/pages/HomePage";
import { NotFoundPage } from "@/pages/NotFoundPage";
import { PitchOwnersPage } from "@/pages/PitchOwnersPage";

const PAGE_COMPONENTS: Record<PageId, () => React.JSX.Element> = {
  home: HomePage,
  pitchOwners: PitchOwnersPage,
};

const PAGE_TITLES: Record<PageId, keyof Messages["meta"]> = {
  home: "homeTitle",
  pitchOwners: "pitchOwnersTitle",
};

export function App() {
  const { route, locale } = useRoute();
  const page = route?.page ?? null;
  const Page = page ? PAGE_COMPONENTS[page] : NotFoundPage;

  useEffect(() => {
    const { meta } = messagesFor(locale);
    document.documentElement.lang = locale;
    document.title = meta[page ? PAGE_TITLES[page] : "notFoundTitle"];
  }, [locale, page]);

  return (
    <I18nProvider locale={locale}>
      <MotionProvider routeKey={`${locale}:${page}`}>
        <SiteNav page={page} />
        <Page />
        <SiteFooter />
      </MotionProvider>
    </I18nProvider>
  );
}
