import type { ReactNode } from "react";
import { UpdateBanner } from "@/components/updates/UpdateBanner";
import { cn } from "@/lib/utils";

interface PlainScreenProps {
  children: ReactNode;
  /** Layout classes for the centred content. */
  className?: string;
}

/**
 * The frame of the screens without a sidebar: one background up to the top edge, room for the
 * window buttons, the update banner, and content centred in what is left. Only <main> scrolls.
 */
export function PlainScreen({ children, className }: PlainScreenProps) {
  return (
    <div className="flex h-svh flex-col pt-(--app-bar-height)">
      <UpdateBanner />
      <main id="main-content" className="flex min-h-0 flex-1 flex-col overflow-y-auto px-6">
        {/* Auto margins centre the content but never cut off its top when it is too tall. */}
        <div className={cn("m-auto flex w-full max-w-[400px] flex-col gap-6 py-6", className)}>{children}</div>
      </main>
    </div>
  );
}
