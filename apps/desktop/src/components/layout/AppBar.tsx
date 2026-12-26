import { Search } from "lucide-react";
import { LogoLockup } from "@/components/brand/LogoLockup";
import { Button } from "@/components/ui/button";
import { Kbd, KbdGroup } from "@/components/ui/kbd";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { AlgiersClock } from "./AlgiersClock";
import { useCommandMenu } from "./CommandMenu";

/**
 * The top of the window on every page with the sidebar: the logo, the sidebar toggle, Search
 * (Ctrl+K) and the time in Algiers, then room for the window buttons (`WindowChrome`). Everything
 * but its buttons moves the window.
 */
export function AppBar() {
  const commandMenu = useCommandMenu();
  return (
    <header
      data-slot="app-bar"
      data-tauri-drag-region="deep"
      className="relative z-40 flex h-(--app-bar-height) shrink-0 items-center gap-3 bg-sidebar pr-(--window-controls-width) pl-3 select-none"
    >
      <LogoLockup />
      {/* `data-app-bar-tool`: index.css lets go of these while a dialog is open. */}
      <SidebarTrigger data-app-bar-tool className="text-sidebar-foreground" />
      <div className="flex min-w-0 flex-1 justify-center">
        <Button
          data-app-bar-tool
          variant="outline"
          size="sm"
          className="w-full max-w-90 justify-start gap-2 text-muted-foreground"
          onClick={commandMenu.open}
        >
          <Search aria-hidden />
          Search
          <KbdGroup className="ml-auto">
            <Kbd>Ctrl</Kbd>
            <Kbd>K</Kbd>
          </KbdGroup>
        </Button>
      </div>
      <div className="pr-2">
        <AlgiersClock />
      </div>
    </header>
  );
}
