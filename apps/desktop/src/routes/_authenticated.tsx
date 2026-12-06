import { createFileRoute, redirect } from "@tanstack/react-router";
import { AppShell } from "@/components/layout/AppShell";
import { sessionGate } from "@/lib/auth/gates";

/** Every page behind sign-in. The gate is for the user's convenience; the API enforces access. */
export const Route = createFileRoute("/_authenticated")({
  beforeLoad: ({ context, location }) => {
    const gate = sessionGate(context.auth.user, location.href);
    if (gate) throw redirect(gate);
  },
  component: AppShell,
});
