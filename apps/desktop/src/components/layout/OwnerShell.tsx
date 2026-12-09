import type { ReactNode } from "react";
import { cn } from "cn";
import { OwnerNavigation } from "./OwnerNavigation";

interface OwnerShellProps {
  children: ReactNode;
  /** Layout classes for <main>; the navigation offset (md:pl-64) is always applied. */
  mainClassName?: string;
  /** Marks the page as loading for assistive technology (aria-busy). */
  busy?: boolean;
}

/** The dashboard frame: the owner navigation beside the page's main content. Every owner page wraps itself in it. */
export function OwnerShell({ children, mainClassName = "flex min-h-screen flex-col pb-20 md:pb-8", busy }: OwnerShellProps) {
  return (
    <div className="flex min-h-screen">
      <OwnerNavigation />
      <main id="main-content" className={cn("flex-1 md:pl-64", mainClassName)} aria-busy={busy || undefined}>
        {children}
      </main>
    </div>
  );
}
