import { useLocation } from "@tanstack/react-router";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { pageScrollTarget } from "@/lib/pageScroll";
import { readSidebarOpen, writeSidebarOpen } from "@/lib/sidebarState";
import { cn } from "@/lib/utils";
import { AppBar } from "./AppBar";
import { AppSidebar } from "./AppSidebar";
import { CommandMenuProvider } from "./CommandMenu";

interface OwnerShellProps {
  children: ReactNode;
  /** Layout classes for <main>. */
  mainClassName?: string;
  /** Marks the page as loading for assistive technology (aria-busy). */
  busy?: boolean;
}

/**
 * The dashboard frame: the app bar, and under it the sidebar beside the page's main content. Every
 * owner page wraps itself in it. Only the main content scrolls.
 */
export function OwnerShell({ children, mainClassName = "flex flex-col pb-8", busy }: OwnerShellProps) {
  const [sidebarOpen, setSidebarOpen] = useState(() => readSidebarOpen(window.localStorage));
  function changeSidebarOpen(open: boolean) {
    setSidebarOpen(open);
    writeSidebarOpen(window.localStorage, open);
  }

  const panel = useRef<HTMLElement>(null);
  usePageScroll(panel);

  return (
    <SidebarProvider open={sidebarOpen} onOpenChange={changeSidebarOpen} className="h-svh flex-col">
      <CommandMenuProvider>
        <AppBar />
        <div className="flex min-h-0 flex-1">
          <AppSidebar />
          <SidebarInset
            ref={panel}
            id="main-content"
            className={cn("min-w-0 overflow-y-auto *:shrink-0 md:peer-data-[variant=inset]:mt-0", mainClassName)}
            aria-busy={busy || undefined}
          >
            {children}
          </SidebarInset>
        </div>
      </CommandMenuProvider>
    </SidebarProvider>
  );
}

/** Makes the page panel scroll as the document would: from its top on a new page, and with the keyboard. */
function usePageScroll(panel: RefObject<HTMLElement | null>) {
  const { pathname } = useLocation();

  // The Admin pages share one shell, so its panel outlives each of them.
  useLayoutEffect(() => {
    if (panel.current) panel.current.scrollTop = 0;
  }, [panel, pathname]);

  // With nothing focused the browser scrolls the document, which never moves here.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey) return;
      if (!panel.current || document.activeElement !== document.body) return;
      const target = pageScrollTarget(event, panel.current);
      if (target === null) return;
      event.preventDefault();
      panel.current.scrollTop = target;
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [panel]);
}
