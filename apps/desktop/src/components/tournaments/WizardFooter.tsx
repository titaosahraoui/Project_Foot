import type { ReactNode } from "react";

/** The buttons of a step. They stay in view under a long list of matches. */
export function WizardFooter({ children }: { children: ReactNode }) {
  return <div className="sticky bottom-0 z-10 -mx-4 flex justify-end gap-3 border-t border-border bg-background px-4 py-4 md:-mx-6 md:px-6">{children}</div>;
}
