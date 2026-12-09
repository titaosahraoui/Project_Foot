import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { HeaderBar } from "./HeaderBar";

interface PageHeaderProps {
  /** The page title: the page's level-1 heading. */
  title: ReactNode;
  /** A shorter title for narrow windows. Defaults to `title`. */
  shortTitle?: ReactNode;
}

/**
 * The bar at the top of each owner page: the title, the Algiers time zone every time on the page is
 * shown in, who is signed in, and Sign Out.
 */
export function PageHeader({ title, shortTitle }: PageHeaderProps) {
  return (
    <HeaderBar>
      <div className="flex items-center gap-3">
        <h1 className="m-0 font-heading text-lg font-bold tracking-wide text-foreground uppercase">
          {shortTitle === undefined ? (
            title
          ) : (
            <>
              <span className="md:hidden">{shortTitle}</span>
              <span className="hidden md:inline">{title}</span>
            </>
          )}
        </h1>
        <Badge variant="secondary" className="hidden rounded-sm font-mono text-muted-foreground lg:inline-flex">
          Africa/Algiers (UTC+1)
        </Badge>
      </div>
    </HeaderBar>
  );
}
