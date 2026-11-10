import { useI18n } from "@/i18n";

type Props = { appStoreUrl: string | null; playStoreUrl: string | null };

/** Links to the stores the app is published in. A store without a link is left out. */
export function StoreBadges({ appStoreUrl, playStoreUrl }: Props) {
  const { t } = useI18n();
  const stores = [
    { url: appStoreUrl, label: t.cta.appStore },
    { url: playStoreUrl, label: t.cta.playStore },
  ].filter((store): store is { url: string; label: string } => store.url !== null);

  return (
    <ul className="store-badges" aria-label={t.cta.storesLabel}>
      {stores.map((store) => (
        <li key={store.url}>
          <a className="button button--brand" href={store.url} rel="noopener">
            {store.label}
          </a>
        </li>
      ))}
    </ul>
  );
}
