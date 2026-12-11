import { useNavigate } from "@tanstack/react-router";
import { ChevronsUpDown, KeyRound, LogOut } from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar";
import { useAuth } from "@/lib/auth/AuthContext";
import { accountInitials, roleLabel } from "@/lib/ownerNavigation";

/** Who is signed in, at the foot of the sidebar: their Role, Change password and Sign out. */
export function AccountMenu() {
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  if (!user) return null;
  const role = roleLabel(user.roles);

  async function onSignOut() {
    await signOut();
    await navigate({ to: "/login", replace: true });
  }

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger render={<SidebarMenuButton size="lg" />}>
            <Avatar aria-hidden className="size-8 rounded-lg">
              <AvatarFallback className="rounded-lg">{accountInitials(user.displayName)}</AvatarFallback>
            </Avatar>
            <span className="grid flex-1 text-left text-sm leading-tight">
              <span className="truncate font-medium">{user.displayName}</span>
              <span className="truncate text-xs text-muted-foreground">{user.email}</span>
            </span>
            <ChevronsUpDown aria-hidden className="ml-auto size-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent side="right" align="end" className="min-w-56">
            {role && (
              <>
                <DropdownMenuGroup>
                  <DropdownMenuLabel>{role}</DropdownMenuLabel>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
              </>
            )}
            <DropdownMenuItem onClick={() => void navigate({ to: "/change-password" })}>
              <KeyRound aria-hidden />
              Change password
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => void onSignOut()}>
              <LogOut aria-hidden />
              Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
