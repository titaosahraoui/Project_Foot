"use client";

import { useEffect, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";

export const CHANGE_PASSWORD_PATH = "/change-password";

/**
 * While the signed-in account must replace its temporary password, every page sends the user to
 * the change-password screen. Children are held back until the session has been restored, so
 * neither protected content nor a "signed out" message flashes before that is known.
 */
export function RequirePasswordChange({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  const mustRedirect =
    !loading && user?.mustChangePassword === true && pathname !== CHANGE_PASSWORD_PATH;

  useEffect(() => {
    if (mustRedirect) router.replace(CHANGE_PASSWORD_PATH);
  }, [mustRedirect, router]);

  if (loading || mustRedirect) return null;
  return <>{children}</>;
}
