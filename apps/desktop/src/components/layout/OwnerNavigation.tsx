import { useQuery } from "@tanstack/react-query";
import { Link, useLocation } from "@tanstack/react-router";
import { cn } from "cn";
import { Badge } from "@/components/ui/badge";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthContext";
import {
  getAdminBarItem,
  getAdminNavItems,
  getOwnerNavItems,
  isAdminArea,
  isRouteActive,
  requestsBadgeCount,
} from "@/lib/ownerNavigation";
import { queryKeys } from "@/lib/queryKeys";

const drawerItem =
  "flex min-h-11 items-center gap-3 rounded-lg border-l-4 px-3.5 py-2.5 font-heading font-semibold tracking-wide transition-colors outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring";
const drawerItemState = (active: boolean) =>
  active
    ? "border-sidebar-primary bg-sidebar-accent text-sidebar-primary"
    : "border-transparent text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground";
const barItem =
  "relative flex min-h-11 flex-col items-center justify-center rounded-md px-3 py-1 font-heading text-[10px] font-bold uppercase transition-colors outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring";
const barItemState = (active: boolean) =>
  active ? "text-sidebar-primary" : "text-sidebar-foreground hover:text-sidebar-accent-foreground";

/**
 * The sidebar (from `md` up) and the bottom bar (narrower windows). The active item follows
 * `isRouteActive`, not the router's own matching, because DISPUTES also covers match result disputes.
 */
export function OwnerNavigation() {
  const { pathname } = useLocation();
  const { user } = useAuth();

  const { data: actionQueue } = useQuery({
    queryKey: queryKeys.viewerActionQueue(),
    queryFn: () => api.getViewerActionQueue(),
    enabled: !!user,
  });
  const pendingRequests = requestsBadgeCount(actionQueue);

  const navItems = getOwnerNavItems().map((item) => ({
    ...item,
    active: isRouteActive(item.to, pathname),
    badge: item.to === "/requests" ? pendingRequests : 0,
  }));
  const adminNavItems = getAdminNavItems(user?.roles).map((item) => ({
    ...item,
    active: isRouteActive(item.to, pathname),
  }));
  const adminBarItem = getAdminBarItem(user?.roles);
  const adminActive = isAdminArea(pathname);

  return (
    <>
      <aside
        aria-label="Owner navigation drawer"
        className="fixed z-30 hidden h-full w-64 flex-col border-r border-sidebar-border bg-sidebar px-4 py-6 md:flex"
      >
        <div className="mb-8 flex items-center justify-center gap-3 px-3">
          <img src="/logo-mark.svg" alt="" width={40} height={40} className="size-10" />
          <span className="font-heading text-xl leading-none font-bold tracking-tight text-foreground">
            <span className="text-primary">Foot</span>Connect
          </span>
        </div>

        <nav aria-label="Main navigation" className="flex flex-1 flex-col gap-1.5">
          {navItems.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              aria-current={item.active ? "page" : undefined}
              className={cn(drawerItem, "justify-between text-sm", drawerItemState(item.active))}
            >
              <span className="flex items-center gap-3">
                <span aria-hidden>{item.icon}</span>
                <span>{item.label}</span>
              </span>
              {item.badge > 0 && (
                <Badge data-testid="requests-badge" className="font-mono font-bold">
                  {item.badge}
                </Badge>
              )}
            </Link>
          ))}

          {adminNavItems.length > 0 && (
            <div className="mt-4 flex flex-col gap-1.5 border-t border-sidebar-border pt-4">
              <span className="px-3.5 font-mono text-[10px] font-bold tracking-wider text-primary uppercase">Admin</span>
              {adminNavItems.map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  aria-current={item.active ? "page" : undefined}
                  className={cn(drawerItem, "text-xs", drawerItemState(item.active))}
                >
                  <span aria-hidden>{item.icon}</span>
                  <span>{item.label}</span>
                </Link>
              ))}
            </div>
          )}
        </nav>
      </aside>

      <nav
        aria-label="Mobile navigation bar"
        className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-sidebar-border bg-sidebar/95 px-2 py-1.5 backdrop-blur-md md:hidden"
      >
        {navItems.map((item) => (
          <Link
            key={item.to}
            to={item.to}
            aria-current={item.active ? "page" : undefined}
            className={cn(barItem, barItemState(item.active))}
          >
            <span aria-hidden className="text-base">
              {item.icon}
            </span>
            <span>{item.label}</span>
            {item.badge > 0 && (
              <Badge className="absolute top-1 right-2 size-4 p-0 font-mono text-[9px] font-extrabold">{item.badge}</Badge>
            )}
          </Link>
        ))}
        {adminBarItem && (
          <Link
            to={adminBarItem.to}
            aria-current={adminActive ? "page" : undefined}
            className={cn(barItem, barItemState(adminActive))}
          >
            <span aria-hidden className="text-base">
              {adminBarItem.icon}
            </span>
            <span>{adminBarItem.label}</span>
          </Link>
        )}
      </nav>
    </>
  );
}
