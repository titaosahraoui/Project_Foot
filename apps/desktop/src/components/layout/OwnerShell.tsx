import { useState, type ReactNode } from "react";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { readSidebarOpen, writeSidebarOpen } from "@/lib/sidebarState";
import { AppSidebar } from "./AppSidebar";
import { CommandMenuProvider } from "./CommandMenu";

interface OwnerShellProps {
  children: ReactNode;
  /** Layout classes for <main>. */
  mainClassName?: string;
  /** Marks the page as loading for assistive technology (aria-busy). */
  busy?: boolean;
}

/** The dashboard frame: the sidebar beside the page's main content. Every owner page wraps itself in it. */
export function OwnerShell({ children, mainClassName = "flex flex-col pb-8", busy }: OwnerShellProps) {
  const [sidebarOpen, setSidebarOpen] = useState(() => readSidebarOpen(window.localStorage));
  function changeSidebarOpen(open: boolean) {
    setSidebarOpen(open);
    writeSidebarOpen(window.localStorage, open);
  }

  return (
    <SidebarProvider open={sidebarOpen} onOpenChange={changeSidebarOpen}>
      <CommandMenuProvider>
        <AppSidebar />
        <SidebarInset id="main-content" className={mainClassName} aria-busy={busy || undefined}>
          {children}
        </SidebarInset>
      </CommandMenuProvider>
    </SidebarProvider>
  );
}
