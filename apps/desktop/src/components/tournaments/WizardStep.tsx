import { useEffect, useRef, type ReactNode } from "react";

interface WizardStepProps {
  titles: readonly string[];
  step: number;
  /** The field that has the focus when the page opens. */
  firstField: string;
  children: ReactNode;
}

/**
 * One step of a form on its own page. The page opens on its first field. A new step replaces the button that was
 * pressed, so the focus goes to its title.
 */
export function WizardStep({ titles, step, firstField, children }: WizardStepProps) {
  const title = useRef<HTMLHeadingElement>(null);
  const shown = useRef<number | null>(null);
  useEffect(() => {
    if (shown.current === step) return;
    const isOpening = shown.current === null;
    shown.current = step;
    if (isOpening) return document.getElementById(firstField)?.focus();
    title.current?.focus({ preventScroll: true });
    document.getElementById("main-content")?.scrollTo({ top: 0 });
  }, [step, firstField]);

  return (
    <div className="flex min-h-full flex-col gap-6">
      <div>
        <p className="text-sm text-muted-foreground">
          Step {step + 1} of {titles.length}
        </p>
        <h2 ref={title} tabIndex={-1} className="font-heading text-2xl font-bold text-foreground outline-none">
          {titles[step]}
        </h2>
      </div>
      {children}
    </div>
  );
}
