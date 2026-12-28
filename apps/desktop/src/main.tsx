import "@fontsource/barlow-condensed/700.css";
import "@fontsource/barlow-condensed/800.css";
import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import "./index.css";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRouter, RouterProvider } from "@tanstack/react-router";
import { StrictMode, useEffect, useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import { StartupScreen } from "@/components/auth/StartupScreen";
import { WindowChrome } from "@/components/layout/WindowChrome";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { api, credentials, setAccessToken } from "@/lib/api";
import { appUpdates } from "@/lib/appUpdates";
import { hideOnClose } from "@/lib/appWindow";
import { AuthProvider } from "@/lib/auth/AuthContext";
import { createAuthStore } from "@/lib/auth/authStore";
import { createSession } from "@/lib/auth/session";
import { closingHides, isFirstHide, readKeepRunning, STILL_RUNNING_ALERT } from "@/lib/keepRunning";
import { applyThemeVars } from "@/lib/themeVars";
import { showWindowsAlert } from "@/lib/windowsAlert";
import { routeTree } from "./routeTree.gen";

// Theme first, so the first paint is already in FootConnect colours.
applyThemeVars(document.documentElement);

const queryClient = new QueryClient();
const auth = createAuthStore({
  session: createSession({ api, credentials, setAccessToken }),
  clearCache: () => queryClient.clear(),
});

const router = createRouter({ routeTree, context: { queryClient, auth } });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

function App() {
  const { status } = useSyncExternalStore(auth.subscribe, auth.getSnapshot);

  // Re-run the route gates whenever the session changes, so a session that ends sends the user
  // to sign in from whatever page they are on.
  useEffect(() => auth.subscribe(() => void router.invalidate()), []);

  // Once per launch, after the session has been restored (or could not be): a failed check is ignored.
  useEffect(() => {
    if (status !== "loading") void appUpdates.checkAtLaunch();
  }, [status]);

  if (status === "loading" || status === "unreachable") {
    return <StartupScreen unreachable={status === "unreachable"} onRetry={() => void auth.restore()} />;
  }
  return (
    <TooltipProvider>
      <RouterProvider router={router} />
      <Toaster theme="dark" position="bottom-right" />
    </TooltipProvider>
  );
}

void auth.restore();

hideOnClose({
  hides: () => closingHides(auth.user, readKeepRunning(window.localStorage)),
  onHidden: () => {
    if (isFirstHide(window.localStorage)) showWindowsAlert(STILL_RUNNING_ALERT);
  },
  // In the tray the app can run for weeks, so opening the window looks for an update like a launch does.
  onReopened: () => void appUpdates.check(),
}).catch((error: unknown) => console.warn("Closing the window will quit the app", error));

// First, and in a root of its own: the window can be moved and closed whatever happens to the app.
createRoot(document.getElementById("window-chrome")!).render(
  <StrictMode>
    <WindowChrome />
  </StrictMode>,
);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <AuthProvider store={auth}>
        <App />
      </AuthProvider>
    </QueryClientProvider>
  </StrictMode>,
);
