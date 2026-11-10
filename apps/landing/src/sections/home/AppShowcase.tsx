import type { ReactNode } from "react";
import { SectionHeader } from "@/components/layout/SectionHeader";
import { useI18n } from "@/i18n";

type ScreenProps = { title: string; caption: string; body: string; children: ReactNode };

/**
 * A phone frame holding an illustrative screen. The screen is decorative (hidden from assistive
 * technology); the caption beside it carries the meaning. Real screenshots replace these in slice [8.6].
 */
function Screen({ title, caption, body, children }: ScreenProps) {
  return (
    <figure className="app-screen">
      <div className="phone" aria-hidden="true">
        <p className="phone__title">{title}</p>
        {children}
      </div>
      <figcaption>
        <h3 className="display-pull">{caption}</h3>
        <p>{body}</p>
      </figcaption>
    </figure>
  );
}

export function AppShowcase() {
  const { t } = useI18n();
  const copy = t.home.app;
  const { opponents, booking, result } = copy.screens;

  return (
    <section id="app" className="section container" aria-labelledby="app-title">
      <SectionHeader
        id="app-title"
        overline={copy.overline}
        headline={copy.headline}
        lead={copy.lead}
      />
      <div className="app-screens">
        <Screen title={opponents.title} caption={opponents.caption} body={opponents.body}>
          {opponents.teams.map((team, index) => (
            <div key={team.name} className="phone__card">
              <p className="phone__strong">{team.name}</p>
              <p className="phone__stat">{team.detail}</p>
              {index === 0 && <span className="phone__button">{opponents.challenge}</span>}
            </div>
          ))}
        </Screen>
        <Screen title={booking.title} caption={booking.caption} body={booking.body}>
          <div className="phone__card phone__card--selected">
            <p className="phone__stat phone__stat--strong">{booking.gameOption}</p>
          </div>
          <p className="phone__label">{booking.slotsLabel}</p>
          <div className="phone__slots">
            {booking.slots.map((slot, index) => (
              <span
                key={slot}
                className={`phone__slot${index === 1 ? " phone__slot--selected" : ""}`}
              >
                {slot}
              </span>
            ))}
          </div>
          <span className="phone__button">{booking.action}</span>
        </Screen>
        <Screen title={result.title} caption={result.caption} body={result.body}>
          <div className="phone__card phone__result">
            <p className="phone__label phone__label--accent">{result.status}</p>
            <p className="phone__score">{result.score}</p>
            <p className="phone__strong">
              {result.home} · {result.away}
            </p>
          </div>
          {result.parties.map((party, index) => (
            <p key={index} className="phone__check">
              <span>{party}</span>
              <span className="phone__tick">✓</span>
            </p>
          ))}
          <p className="phone__stat phone__stat--accent">{result.elo}</p>
        </Screen>
      </div>
      <p className="section-note">{copy.exampleNote}</p>
    </section>
  );
}
