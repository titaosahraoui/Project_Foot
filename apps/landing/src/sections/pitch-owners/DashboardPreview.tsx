import { Reveal } from "@/components/motion/Reveal";
import { useI18n } from "@/i18n";

/**
 * A browser frame holding two illustrative dashboard screens: Today, and a Booking request from
 * Requests. The frame is decorative (hidden from assistive technology); the benefits below carry
 * the meaning. Real screenshots replace it in slice [8.6].
 */
export function DashboardPreview() {
  const { t } = useI18n();
  const copy = t.pitchOwners.preview;
  const { request } = copy;

  return (
    <Reveal className="owner-preview" index={8}>
      <div className="browser" aria-hidden="true">
        <div className="browser__bar">
          <span className="browser__dot" />
          <span className="browser__dot" />
          <span className="browser__dot" />
        </div>
        <div className="browser__body">
          <div className="dash__day">
            <p className="dash__title">{copy.title}</p>
            {copy.matches.map((match) => (
              <div key={match.time} className="dash__row">
                <span className="dash__time">{match.time}</span>
                <span className="dash__match">
                  <span className="dash__strong">{match.teams}</span>
                  <span className="dash__stat">{match.gameOption}</span>
                </span>
                <span className="dash__status">{match.status}</span>
              </div>
            ))}
          </div>
          <div className="dash__request">
            <p className="dash__title">{request.label}</p>
            <p className="dash__stat dash__stat--strong">{request.slot}</p>
            {request.teams.map((team) => (
              <p key={team.name} className="dash__team">
                <span className="dash__strong">{team.name}</span>
                <span className="dash__stat">{team.reliability}</span>
              </p>
            ))}
            <div className="dash__actions">
              <span className="dash__button dash__button--brand">{request.confirm}</span>
              <span className="dash__button">{request.decline}</span>
            </div>
          </div>
        </div>
      </div>
      <p className="section-note">{copy.note}</p>
    </Reveal>
  );
}
