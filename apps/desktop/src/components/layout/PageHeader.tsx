import { useNavigate } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth/AuthContext";
import { canAccessAdmin } from "@/lib/ownerNavigation";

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
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const isAdmin = canAccessAdmin(user?.roles);

  async function onSignOut() {
    await signOut();
    await navigate({ to: "/login", replace: true });
  }

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-border bg-background/80 px-6 backdrop-blur-md">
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

      {user && (
        <div className="flex items-center gap-3">
          <span className="hidden text-xs text-muted-foreground sm:inline">
            Signed in as <strong className="text-foreground">{user.displayName}</strong>
            {isAdmin && <Badge className="ml-1.5 rounded-sm font-mono text-[10px] font-bold">ADMIN</Badge>}
          </span>
          <Button variant="outline" onClick={() => void onSignOut()}>
            Sign Out
          </Button>
        </div>
      )}
    </header>
  );
}
