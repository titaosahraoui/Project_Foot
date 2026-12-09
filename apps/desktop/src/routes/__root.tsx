import type { QueryClient } from "@tanstack/react-query";
import { createRootRouteWithContext, Outlet } from "@tanstack/react-router";
import type { AuthStore } from "@/lib/auth/authStore";

export interface RouterContext {
  queryClient: QueryClient;
  auth: AuthStore;
}

/** Every page has a `<main id="main-content">` for the skip link to land on. */
function RootLayout() {
  return (
    <>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2.5 focus:font-heading focus:font-bold focus:tracking-wider focus:text-primary-foreground focus:uppercase focus:shadow-lg focus:ring-2 focus:ring-ring focus:outline-none"
      >
        Skip to main content
      </a>
      <Outlet />
    </>
  );
}

export const Route = createRootRouteWithContext<RouterContext>()({
  component: RootLayout,
});
