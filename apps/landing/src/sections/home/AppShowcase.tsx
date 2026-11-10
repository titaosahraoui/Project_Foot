import { marketing } from "@footconnect/ui";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { SectionHeader } from "@/components/layout/SectionHeader";
import { useMotion } from "@/components/motion/MotionProvider";
import { Reveal } from "@/components/motion/Reveal";
import { documentBox, subscribeScroll } from "@/components/motion/scrollFrame";
import { useI18n } from "@/i18n";
import { nearestToCentre, parallaxShift, viewProgress, type Box } from "@/lib/scrollProgress";

const PARALLAX_DEPTHS: readonly number[] = marketing.motion.scroll.parallaxDepths;

type ScreenProps = {
  screen: { title: string; caption: string; body: string };
  active: boolean;
  figureRef: (element: HTMLElement | null) => void;
  layerRef: (element: HTMLElement | null) => void;
  children: ReactNode;
};

/**
 * A phone frame holding an illustrative screen. The screen is decorative (hidden from assistive
 * technology); the caption beside it carries the meaning. Real screenshots replace these in slice [8.6].
 * The figure stays where the layout puts it, so it can be measured; only the inner layer drifts.
 */
function Screen({ screen, active, figureRef, layerRef, children }: ScreenProps) {
  return (
    <figure ref={figureRef} className={`app-screen${active ? " is-active" : ""}`}>
      <div ref={layerRef} className="app-screen__layer">
        <div className="phone" aria-hidden="true">
          <p className="phone__title">{screen.title}</p>
          {children}
        </div>
      </div>
      <figcaption>
        <h3 className="display-pull">{screen.caption}</h3>
        <p>{screen.body}</p>
      </figcaption>
    </figure>
  );
}

/**
 * The app in three screens. With full motion they form a parallax scatter around one caption that
 * swaps to describe the screen nearest the centre of the viewport; otherwise each screen keeps its
 * own caption. The stylesheet makes that switch.
 */
export function AppShowcase() {
  const { t } = useI18n();
  const { reduced } = useMotion();
  const copy = t.home.app;
  const { opponents, booking, result } = copy.screens;
  const captions = [opponents, booking, result];

  const figures = useRef<Array<HTMLElement | null>>([]);
  const layers = useRef<Array<HTMLElement | null>>([]);
  const [activeScreen, setActiveScreen] = useState(0);

  useEffect(() => {
    if (reduced) return;
    const driftingLayers = layers.current;
    let boxes: Box[] = [];

    const unsubscribe = subscribeScroll({
      measure() {
        boxes = figures.current.flatMap((figure) => (figure ? [documentBox(figure)] : []));
      },
      update(frame) {
        boxes.forEach((box, index) => {
          const depth = (PARALLAX_DEPTHS[index] ?? 0) * frame.viewportHeight;
          const shift = parallaxShift(viewProgress(box, frame), depth);
          const layer = driftingLayers[index];
          if (layer) layer.style.transform = `translate3d(0, ${shift.toFixed(1)}px, 0)`;
        });
        setActiveScreen(nearestToCentre(boxes, frame));
      },
    });

    return () => {
      unsubscribe();
      driftingLayers.forEach((layer) => layer?.style.removeProperty("transform"));
    };
  }, [reduced]);

  const screenProps = (index: number) => ({
    active: index === activeScreen,
    figureRef: (element: HTMLElement | null) => {
      figures.current[index] = element;
    },
    layerRef: (element: HTMLElement | null) => {
      layers.current[index] = element;
    },
  });

  return (
    <section id="app" className="section container" aria-labelledby="app-title">
      <SectionHeader
        id="app-title"
        overline={copy.overline}
        headline={copy.headline}
        lead={copy.lead}
      />
      <div className="app-screens">
        <Screen screen={opponents} {...screenProps(0)}>
          {opponents.teams.map((team, index) => (
            <div key={team.name} className="phone__card">
              <p className="phone__strong">{team.name}</p>
              <p className="phone__stat">{team.detail}</p>
              {index === 0 && <span className="phone__button">{opponents.challenge}</span>}
            </div>
          ))}
        </Screen>
        <Screen screen={booking} {...screenProps(1)}>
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
        <Screen screen={result} {...screenProps(2)}>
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
        {/* The swapping caption repeats the figcaptions for sighted visitors, so it is hidden from
            assistive technology, which reads the figcaptions instead. */}
        <div className="app-captions" aria-hidden="true">
          {captions.map((screen, index) => (
            <div
              key={screen.caption}
              className={`app-caption${index === activeScreen ? " is-active" : ""}`}
            >
              <p className="display-pull">{screen.caption}</p>
              <p>{screen.body}</p>
            </div>
          ))}
        </div>
      </div>
      <Reveal as="p" className="section-note">
        {copy.exampleNote}
      </Reveal>
    </section>
  );
}
