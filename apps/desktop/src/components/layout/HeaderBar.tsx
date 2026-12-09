import { useNavigate } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth/AuthContext";
import { canAccessAdmin } from "@/lib/ownerNavigation";

/**
 * Sticky top bar shared by owner pages (`PageHeader`) and the Admin layout (`AdminLayoutView`),
 * placing caller-supplied content on the left and the signed-in user badge + Sign Out on the right.
 */
export function HeaderBar({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const isAdmin = canAccessAdmin(user?.roles);

  async function onSignOut() {
    await signOut();
    await navigate({ to: "/login", replace: true });
  }

  return (
    <header className="sticky top-0 z-20 flex min-h-16 flex-wrap items-center justify-between gap-4 border-b border-border bg-background/80 px-6 py-3 backdrop-blur-md">
      {children}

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
