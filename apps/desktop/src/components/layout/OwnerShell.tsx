import type { ReactNode } from "react";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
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
  return (
    <SidebarProvider>
      <CommandMenuProvider>
        <AppSidebar />
        <SidebarInset id="main-content" className={mainClassName} aria-busy={busy || undefined}>
          {children}
        </SidebarInset>
      </CommandMenuProvider>
    </SidebarProvider>
  );
}
