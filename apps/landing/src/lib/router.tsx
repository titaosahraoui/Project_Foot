import { useSyncExternalStore, type AnchorHTMLAttributes, type MouseEvent } from "react";
import { localeOf, resolveRoute, type Locale, type Route } from "./routes";

/**
 * A minimal client router for the site's four routes. It renders the page for the current URL and
 * keeps in-site navigation from reloading the page. Static HTML per route is added in slice [8.6].
 */

const NAVIGATE_EVENT = "footconnect:navigate";

function subscribe(onChange: () => void): () => void {
  window.addEventListener("popstate", onChange);
  window.addEventListener(NAVIGATE_EVENT, onChange);
  return () => {
    window.removeEventListener("popstate", onChange);
    window.removeEventListener(NAVIGATE_EVENT, onChange);
  };
}

function usePathname(): string {
  return useSyncExternalStore(
    subscribe,
    () => window.location.pathname,
    () => "/",
  );
}

/** The current route (`null` when the URL matches no page) and the language the URL is in. */
export function useRoute(): { route: Route | null; locale: Locale } {
  const pathname = usePathname();
  return { route: resolveRoute(pathname), locale: localeOf(pathname) };
}

export function navigate(path: string): void {
  if (path === window.location.pathname) return;
  window.history.pushState(null, "", path);
  window.dispatchEvent(new Event(NAVIGATE_EVENT));
  window.scrollTo(0, 0);
}

type LinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & { to: string };

/** An in-site link: a real `<a href>` that navigates without a page reload. */
export function Link({ to, onClick, ...rest }: LinkProps) {
  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    onClick?.(event);
    const opensElsewhere =
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey;
    if (opensElsewhere) return;
    event.preventDefault();
    navigate(to);
  }

  return <a href={to} onClick={handleClick} {...rest} />;
}
