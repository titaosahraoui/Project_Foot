import { useI18n } from "@/i18n";
import { playerCta, siteConfig } from "@/lib/config";
import { EmailCapture } from "./EmailCapture";
import { StoreBadges } from "./StoreBadges";

/** The Player call to action: store badges once the app is live, the email capture until then. */
export function PlayerCta() {
  const { t } = useI18n();
  const cta = playerCta(siteConfig);

  if (cta.kind === "stores") {
    return <StoreBadges appStoreUrl={cta.appStoreUrl} playStoreUrl={cta.playStoreUrl} />;
  }

  return (
    <div className="player-cta">
      <p className="pill pill--outline">{t.cta.comingSoon}</p>
      {cta.kind === "emailCapture" && <EmailCapture endpoint={cta.endpoint} />}
    </div>
  );
}
