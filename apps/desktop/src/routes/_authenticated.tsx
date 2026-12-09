import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { sessionGate } from "@/lib/auth/gates";

/**
 * Every page behind sign-in. The gate is for the user's convenience; the API enforces access.
 * Owner pages wrap themselves in `OwnerShell`; the password change has no navigation.
 */
export const Route = createFileRoute("/_authenticated")({
  beforeLoad: ({ context, location }) => {
    const gate = sessionGate(context.auth.user, location.href);
    if (gate) throw redirect(gate);
  },
  component: Outlet,
});
