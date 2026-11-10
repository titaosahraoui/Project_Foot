import { useEffect, useRef, useState, type CSSProperties } from "react";
import { SectionHeader } from "@/components/layout/SectionHeader";
import { useMotion } from "@/components/motion/MotionProvider";
import { Reveal } from "@/components/motion/Reveal";
import { documentBox, subscribeScroll } from "@/components/motion/scrollFrame";
import { useI18n } from "@/i18n";
import { pinProgress, sceneAt, type Box } from "@/lib/scrollProgress";

const twoDigits = (value: number) => String(value).padStart(2, "0");

function stepClass(index: number, activeScene: number): string {
  if (index === activeScene) return "loop-step is-active";
  return index < activeScene ? "loop-step is-past" : "loop-step";
}

/**
 * The competitive loop in five steps. With full motion the section pins and each step is one scene
 * that the scroll moves through; otherwise it is a plain list. The stylesheet makes that switch, so
 * this component only reports which scene the scroll has reached.
 */
export function Loop() {
  const { t } = useI18n();
  const { reduced } = useMotion();
  const copy = t.home.loop;
  const sceneCount = copy.steps.length;

  const sectionRef = useRef<HTMLElement>(null);
  const barRef = useRef<HTMLSpanElement>(null);
  const [activeScene, setActiveScene] = useState(0);

  useEffect(() => {
    if (reduced) return;
    let box: Box = { top: 0, height: 0 };

    return subscribeScroll({
      measure() {
        if (sectionRef.current) box = documentBox(sectionRef.current);
      },
      update(frame) {
        const progress = pinProgress(box, frame);
        if (barRef.current) barRef.current.style.transform = `scaleX(${progress.toFixed(4)})`;
        setActiveScene(sceneAt(progress, sceneCount));
      },
    });
  }, [reduced, sceneCount]);

  return (
    <section
      ref={sectionRef}
      id="loop"
      className="section loop"
      style={{ "--scenes": sceneCount } as CSSProperties}
      aria-labelledby="loop-title"
    >
      <div className="loop__stage container">
        <SectionHeader id="loop-title" overline={copy.overline} headline={copy.headline} />
        <Reveal as="ol" className="loop-steps">
          {copy.steps.map((step, index) => (
            <li key={step.title} className={stepClass(index, activeScene)}>
              <span className="loop-step__number" aria-hidden="true">
                {twoDigits(index + 1)}
              </span>
              <h3 className="display-pull">{step.title}</h3>
              <p>{step.body}</p>
            </li>
          ))}
        </Reveal>
        <div className="loop__rail" aria-hidden="true">
          <span className="loop__counter">
            {twoDigits(activeScene + 1)} / {twoDigits(sceneCount)}
          </span>
          <span className="loop__bar">
            <span ref={barRef} />
          </span>
        </div>
      </div>
    </section>
  );
}
