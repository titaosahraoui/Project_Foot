import { Link, Outlet, useNavigate } from "@tanstack/react-router";
import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth/AuthContext";

/** The frame around every signed-in page. Navigation grows as screens are ported. */
export function AppShell() {
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const isAdmin = user?.roles.includes("ADMIN") ?? false;

  async function onSignOut() {
    await signOut();
    await navigate({ to: "/login", replace: true });
  }

  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex items-center gap-6 border-b border-border bg-sidebar px-6 py-3">
        <span className="font-heading text-lg font-bold uppercase text-primary">FootConnect</span>
        {!user?.mustChangePassword && (
          <nav className="flex gap-4 text-sm text-sidebar-foreground">
            <Link to="/" activeOptions={{ exact: true }} activeProps={{ className: "text-foreground" }}>
              Today
            </Link>
            {isAdmin && (
              <Link to="/admin" activeProps={{ className: "text-foreground" }}>
                Admin
              </Link>
            )}
          </nav>
        )}
        <div className="ml-auto flex items-center gap-3 text-sm text-muted-foreground">
          <span>{user?.displayName}</span>
          <Button variant="ghost" size="sm" onClick={() => void onSignOut()}>
            <LogOut />
            Sign out
          </Button>
        </div>
      </header>
      <Outlet />
    </div>
  );
}
