import { Link, Outlet, useLocation } from "@tanstack/react-router";
import { HeaderBar } from "@/components/layout/HeaderBar";
import { OwnerShell } from "@/components/layout/OwnerShell";
import { useAuth } from "@/lib/auth/AuthContext";
import { getAdminNavItems, isRouteActive } from "@/lib/ownerNavigation";
import { cn } from "@/lib/utils";

/**
 * The Admin Center frame (L1): OwnerShell with the Admin Center sticky bar, section tabs,
 * signed-in badge, and Sign Out. Access is gated in `routes/_authenticated/admin/route.tsx`.
 */
export function AdminLayoutView() {
  const { pathname } = useLocation();
  const { user } = useAuth();
  const adminNavItems = getAdminNavItems(user?.roles);

  return (
    <OwnerShell>
      <HeaderBar>
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-heading text-lg font-bold tracking-wide text-foreground uppercase">
            Admin Center
          </span>
          <nav aria-label="Admin sections" className="ml-2 flex items-center gap-1.5">
            {adminNavItems.map((item) => {
              const active = isRouteActive(item.to, pathname);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3.5 py-2 font-mono text-xs font-bold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    active
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  <span aria-hidden="true">{item.icon}</span>
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>
      </HeaderBar>

      <div className="w-full flex-1">
        <Outlet />
      </div>
    </OwnerShell>
  );
}
