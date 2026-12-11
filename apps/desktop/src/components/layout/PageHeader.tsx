import { Link } from "@tanstack/react-router";
import { Search } from "lucide-react";
import { Fragment, type ReactNode } from "react";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import { Kbd, KbdGroup } from "@/components/ui/kbd";
import { SidebarTrigger } from "@/components/ui/sidebar";
import type { NavPath } from "@/lib/ownerNavigation";
import { AlgiersClock } from "./AlgiersClock";
import { useCommandMenu } from "./CommandMenu";

/** One step of a page's breadcrumb. The last step is the current page and has no link. */
export interface BreadcrumbStep {
  label: string;
  /** A page without path parameters, so its link needs none. */
  to?: Exclude<NavPath, "/pitches/$id">;
}

interface PageHeaderProps {
  /** The page title: the page's level-1 heading. */
  title: ReactNode;
  /** A line under the title when the page has no breadcrumb, such as Today's date. */
  context?: ReactNode;
  breadcrumb?: readonly BreadcrumbStep[];
}

/**
 * The bar at the top of each owner page: the sidebar toggle, the title with its breadcrumb or
 * context line, Search (Ctrl+K) and the time in Algiers.
 */
export function PageHeader({ title, context, breadcrumb }: PageHeaderProps) {
  const commandMenu = useCommandMenu();

  return (
    <header className="sticky top-0 z-20 flex min-h-16 items-center gap-4 border-b border-border bg-background/80 px-6 py-3 backdrop-blur-md">
      <SidebarTrigger className="-ml-2 size-9" />
      <div className="min-w-0 flex-1">
        <h1 className="m-0 truncate font-heading text-[32px] leading-tight font-bold text-foreground">{title}</h1>
        {breadcrumb ? (
          <Breadcrumb>
            <BreadcrumbList>
              {breadcrumb.map((step, index) => (
                <Fragment key={`${step.label}-${index}`}>
                  {index > 0 && <BreadcrumbSeparator />}
                  <BreadcrumbItem>
                    {step.to ? (
                      <BreadcrumbLink render={<Link to={step.to} />}>{step.label}</BreadcrumbLink>
                    ) : (
                      <BreadcrumbPage>{step.label}</BreadcrumbPage>
                    )}
                  </BreadcrumbItem>
                </Fragment>
              ))}
            </BreadcrumbList>
          </Breadcrumb>
        ) : context ? (
          <p className="m-0 text-sm text-muted-foreground">{context}</p>
        ) : null}
      </div>
      <Button variant="outline" className="h-9 gap-2 text-muted-foreground" onClick={commandMenu.open}>
        <Search aria-hidden />
        Search
        <KbdGroup>
          <Kbd>Ctrl</Kbd>
          <Kbd>K</Kbd>
        </KbdGroup>
      </Button>
      <AlgiersClock />
    </header>
  );
}
