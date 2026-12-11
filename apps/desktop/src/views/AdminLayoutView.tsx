import { Outlet } from "@tanstack/react-router";
import { OwnerShell } from "@/components/layout/OwnerShell";

/**
 * The Admin pages' frame: the same shell as the owner pages, whose sidebar holds the Admin group.
 * Access is gated in `routes/_authenticated/admin/route.tsx`.
 */
export function AdminLayoutView() {
  return (
    <OwnerShell>
      <Outlet />
    </OwnerShell>
  );
}
