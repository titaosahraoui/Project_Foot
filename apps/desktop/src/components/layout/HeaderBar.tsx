import type { ReactNode } from "react";

/** Sticky top bar of owner pages (`PageHeader`). The account menu in the sidebar holds who is signed in and Sign out. */
export function HeaderBar({ children }: { children: ReactNode }) {
  return (
    <header className="sticky top-0 z-20 flex min-h-16 flex-wrap items-center justify-between gap-4 border-b border-border bg-background/80 px-6 py-3 backdrop-blur-md">
      {children}
    </header>
  );
}
