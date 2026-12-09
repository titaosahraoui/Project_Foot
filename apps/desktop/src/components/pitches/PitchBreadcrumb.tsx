import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";

/** "Pitches / {current}" above a Pitch page, with an optional link on the right. */
export function PitchBreadcrumb({ current, aside }: { current: string; aside?: ReactNode }) {
  return (
    <nav aria-label="Breadcrumb" className="flex items-center justify-between gap-2 font-mono text-xs text-muted-foreground">
      <div className="flex items-center gap-2">
        <Link to="/pitches" className="transition-colors hover:text-foreground">
          Pitches
        </Link>
        <span aria-hidden="true">/</span>
        <span className="font-bold text-foreground" aria-current="page">
          {current}
        </span>
      </div>
      {aside}
    </nav>
  );
}
