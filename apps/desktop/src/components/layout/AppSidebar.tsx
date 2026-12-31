import { useQuery } from "@tanstack/react-query";
import { Link, useLocation } from "@tanstack/react-router";
import { CalendarDays, ChartColumn, Inbox, LayoutDashboard, MapPin, Scale, Trophy, Users, type LucideIcon } from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar";
import { UpdateBanner } from "@/components/updates/UpdateBanner";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthContext";
import {
  getAdminNavItems,
  getOwnerNavItems,
  isPitchOwner,
  isRouteActive,
  requestsBadgeCount,
  type NavIcon,
  type NavItem,
} from "@/lib/ownerNavigation";
import { queryKeys } from "@/lib/queryKeys";
import { proposalsQuery } from "@/lib/tournamentQueries";
import { AccountMenu } from "./AccountMenu";

const ICONS: Record<NavIcon, LucideIcon> = {
  today: LayoutDashboard,
  requests: Inbox,
  schedule: CalendarDays,
  tournaments: Trophy,
  pitches: MapPin,
  insights: ChartColumn,
  "pitch-owners": Users,
  disputes: Scale,
};

/**
 * The dashboard sidebar: the owner pages, the Admin pages for Admins, the update card and the
 * account menu. It collapses to icons (Ctrl+B or the rail). The active item follows
 * `isRouteActive`, not the router's own matching, because Disputes also covers match result disputes.
 */
export function AppSidebar() {
  const { pathname } = useLocation();
  const { user } = useAuth();

  const { data: actionQueue } = useQuery({
    queryKey: queryKeys.viewerActionQueue(),
    queryFn: () => api.getViewerActionQueue(),
    enabled: !!user,
  });
  const { data: proposals } = useQuery({ ...proposalsQuery, enabled: isPitchOwner(user?.roles) });
  const pendingRequests = requestsBadgeCount(actionQueue, proposals);
  const adminItems = getAdminNavItems(user?.roles);

  return (
    <Sidebar
      variant="inset"
      collapsible="icon"
      // The sidebar is fixed to the window: start it under the app bar.
      className="top-(--app-bar-height) h-[calc(100svh-var(--app-bar-height))] pt-0"
    >
      <SidebarContent>
        <nav aria-label="Main navigation">
          <SidebarGroup>
            <SidebarGroupContent>
              <SidebarMenu>
                {getOwnerNavItems(user?.roles).map((item) => (
                  <NavMenuItem
                    key={item.to}
                    item={item}
                    pathname={pathname}
                    badge={item.to === "/requests" ? pendingRequests : 0}
                  />
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
          {adminItems.length > 0 && (
            <SidebarGroup>
              <SidebarGroupLabel>Admin</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {adminItems.map((item) => (
                    <NavMenuItem key={item.to} item={item} pathname={pathname} badge={0} />
                  ))}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          )}
        </nav>
      </SidebarContent>
      <SidebarFooter>
        <UpdateBanner variant="card" />
        <AccountMenu />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}

function NavMenuItem({ item, pathname, badge }: { item: NavItem; pathname: string; badge: number }) {
  const active = isRouteActive(item.to, pathname);
  const Icon = ICONS[item.icon];
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        isActive={active}
        tooltip={item.label}
        className="h-9"
        render={<Link to={item.to} aria-current={active ? "page" : undefined} />}
      >
        <Icon aria-hidden />
        <span>{item.label}</span>
      </SidebarMenuButton>
      {badge > 0 && (
        <SidebarMenuBadge data-testid="requests-badge" className="top-2 bg-primary text-primary-foreground peer-hover/menu-button:text-primary-foreground peer-data-active/menu-button:text-primary-foreground">
          {badge}
        </SidebarMenuBadge>
      )}
    </SidebarMenuItem>
  );
}
