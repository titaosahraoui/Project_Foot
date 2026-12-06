import { createFileRoute, redirect } from "@tanstack/react-router";
import { afterSignIn } from "@/lib/auth/gates";
import { LoginView } from "@/views/LoginView";

export const Route = createFileRoute("/login")({
  validateSearch: (search: Record<string, unknown>): { redirect?: string } =>
    typeof search.redirect === "string" ? { redirect: search.redirect } : {},
  beforeLoad: ({ context, search }) => {
    if (context.auth.user) throw redirect({ href: afterSignIn(search.redirect) });
  },
  component: LoginView,
});
