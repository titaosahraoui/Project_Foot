import React from "react";
import { OwnerNavigation } from "./OwnerNavigation";

interface OwnerShellProps {
  children: React.ReactNode;
  /** Layout classes for <main>; the nav offset (md:pl-64) is always applied. */
  mainClassName?: string;
  busy?: boolean;
}

/** The dashboard frame: owner navigation beside the page's main content. */
export function OwnerShell({
  children,
  mainClassName = "flex flex-col min-h-screen pb-20 md:pb-8",
  busy,
}: OwnerShellProps) {
  return (
    <div className="flex min-h-screen bg-layer-0 bg-grid-pattern">
      <OwnerNavigation />
      <main
        id="main-content"
        className={`flex-1 md:pl-64 ${mainClassName}`}
        aria-busy={busy || undefined}
      >
        {children}
      </main>
    </div>
  );
}
