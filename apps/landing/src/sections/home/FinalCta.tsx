import { PlayerCta } from "@/components/cta/PlayerCta";
import { useI18n } from "@/i18n";

export function FinalCta() {
  const { t } = useI18n();
  const copy = t.home.finalCta;

  return (
    <section id="join" className="section final-cta container" aria-labelledby="join-title">
      <h2 id="join-title" className="display-hero">
        {copy.headline}
      </h2>
      <p className="lead">{copy.lead}</p>
      <PlayerCta />
    </section>
  );
}
