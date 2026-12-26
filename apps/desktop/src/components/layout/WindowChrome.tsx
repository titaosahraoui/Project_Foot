import { Copy, Minus, Square, X, type LucideIcon } from "lucide-react";
import { useSyncExternalStore } from "react";
import { appWindow, windowState } from "@/lib/appWindow";
import { cn } from "@/lib/utils";

/**
 * What the Windows title bar used to do: a strip across the top that moves the window, and the
 * window buttons. `main.tsx` mounts it in a React root of its own, so the window can still be
 * closed when the app fails to render.
 */
export function WindowChrome() {
  const maximized = useSyncExternalStore(windowState.subscribe, windowState.getSnapshot);
  return (
    <>
      {/* Tauri's own script drags the window from here, and maximizes it on a double-click. */}
      <div data-tauri-drag-region className="fixed inset-x-0 top-0 z-30 h-(--app-bar-height)" />
      <div className="fixed top-0 right-0 z-60 flex h-(--app-bar-height) w-(--window-controls-width)">
        <WindowButton label="Minimize" icon={Minus} onClick={() => void appWindow.minimize()} />
        <WindowButton
          label={maximized ? "Restore" : "Maximize"}
          icon={maximized ? Copy : Square}
          // Copy's front square sits bottom left; Windows draws Restore the other way round.
          iconClassName={maximized ? "size-3.5 -scale-x-100" : "size-3"}
          onClick={() => void appWindow.toggleMaximize()}
        />
        <WindowButton
          label="Close"
          icon={X}
          className="hover:bg-destructive hover:text-background"
          onClick={() => void appWindow.close()}
        />
      </div>
    </>
  );
}

interface WindowButtonProps {
  label: string;
  icon: LucideIcon;
  onClick: () => void;
  className?: string;
  iconClassName?: string;
}

function WindowButton({ label, icon: Icon, onClick, className, iconClassName = "size-4" }: WindowButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      // Like a native title bar, a click never takes focus, so it can't disturb an open dialog.
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className={cn(
        "flex h-full flex-1 items-center justify-center text-text-secondary transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset",
        className,
      )}
    >
      <Icon aria-hidden className={iconClassName} />
    </button>
  );
}
