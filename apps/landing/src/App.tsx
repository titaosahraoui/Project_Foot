import { useEffect } from "react";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { SiteNav } from "@/components/layout/SiteNav";
import { MotionProvider } from "@/components/motion/MotionProvider";
import { I18nProvider } from "@/i18n";
import { useRoute } from "@/lib/router";
import { routeKey, type PageId } from "@/lib/routes";
import { pageMeta } from "@/lib/seo";
import { DeleteAccountPage } from "@/pages/DeleteAccountPage";
import { HomePage } from "@/pages/HomePage";
import { JoinPage } from "@/pages/JoinPage";
import { NotFoundPage } from "@/pages/NotFoundPage";
import { PitchOwnersPage } from "@/pages/PitchOwnersPage";
import { PrivacyPage } from "@/pages/PrivacyPage";

const PAGE_COMPONENTS: Record<PageId, () => React.JSX.Element> = {
  home: HomePage,
  pitchOwners: PitchOwnersPage,
  privacy: PrivacyPage,
  deleteAccount: DeleteAccountPage,
  join: JoinPage,
};

export function App() {
  const { route, locale } = useRoute();
  const page = route?.page ?? null;
  const Page = page ? PAGE_COMPONENTS[page] : NotFoundPage;

  // Each route's HTML is prerendered with its own head. This keeps the language, title and
  // description current when the visitor moves between pages without a reload.
  useEffect(() => {
    const { title, description } = pageMeta({ route: page ? { page, locale } : null, locale });
    document.documentElement.lang = locale;
    document.title = title;
    document.querySelector('meta[name="description"]')?.setAttribute("content", description);
  }, [locale, page]);

  return (
    <I18nProvider locale={locale}>
      <MotionProvider routeKey={routeKey({ route, locale })}>
        <SiteNav page={page} />
        <Page />
        <SiteFooter />
      </MotionProvider>
    </I18nProvider>
  );
}
