import { marketing } from "@footconnect/ui";
import { useEffect, useState, type MouseEvent } from "react";
import { useMotion } from "@/components/motion/MotionProvider";
import { subscribeScroll } from "@/components/motion/scrollFrame";
import { useI18n } from "@/i18n";
import { Link } from "@/lib/router";
import { pathFor, type PageId } from "@/lib/routes";
import { navStep, type NavState } from "@/lib/scrollProgress";
import { LanguageSwitch } from "./LanguageSwitch";

const NAV_SCROLL = {
  topZone: marketing.layout.navH,
  tolerance: marketing.motion.scroll.navTolerance,
};

/** Moves to the content without changing the address: on the Join page its `#` part is the Team code. */
function skipToContent(event: MouseEvent) {
  event.preventDefault();
  const main = document.getElementById("main");
  main?.setAttribute("tabindex", "-1");
  main?.focus();
}

/**
 * The site nav. It stays at the top of the viewport, hides while the visitor scrolls down and returns
 * when they scroll up. With reduced motion it never hides.
 */
export function SiteNav({ page }: { page: PageId | null }) {
  const { locale, t } = useI18n();
  const { reduced } = useMotion();
  const [hidden, setHidden] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const links: Array<{ page: PageId; label: string }> = [
    { page: "home", label: t.nav.home },
    { page: "pitchOwners", label: t.nav.pitchOwners },
  ];

  useEffect(() => {
    let nav: NavState = { hidden: false, anchorY: window.scrollY };

    return subscribeScroll({
      update({ scrollY }) {
        setScrolled(scrollY > NAV_SCROLL.topZone);
        nav = navStep(nav, scrollY, NAV_SCROLL);
        setHidden(nav.hidden && !reduced);
      },
    });
  }, [reduced]);

  const classes = ["site-nav", scrolled && "is-scrolled", hidden && "is-hidden"]
    .filter(Boolean)
    .join(" ");

  return (
    <header className={classes}>
      <a className="skip-link" href="#main" onClick={skipToContent}>
        {t.nav.skipToContent}
      </a>
      <Link to={pathFor("home", locale)} className="site-nav__brand" aria-label={t.nav.homeAria}>
        <img src="/logo-mark.svg" alt="" width={32} height={32} />
        <span>FootConnect</span>
      </Link>
      <nav className="site-nav__links" aria-label={t.nav.mainAria}>
        {links.map((link) => (
          <Link
            key={link.page}
            to={pathFor(link.page, locale)}
            className="site-nav__link"
            aria-current={link.page === page ? "page" : undefined}
          >
            {link.label}
          </Link>
        ))}
      </nav>
      <LanguageSwitch page={page ?? "home"} />
    </header>
  );
}
