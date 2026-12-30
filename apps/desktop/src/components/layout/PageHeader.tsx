import { Link } from "@tanstack/react-router";
import { Fragment, type ReactNode } from "react";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import type { NavPath } from "@/lib/ownerNavigation";

/** One step of a page's breadcrumb. The last step is the current page and has no link. */
export interface BreadcrumbStep {
  label: string;
  /** A page without path parameters, so its link needs none. */
  to?: Exclude<NavPath, "/pitches/$id" | "/tournaments/$id">;
}

interface PageHeaderProps {
  /** The page title: the page's level-1 heading. */
  title: ReactNode;
  /** A line under the title when the page has no breadcrumb, such as Today's date. */
  context?: ReactNode;
  breadcrumb?: readonly BreadcrumbStep[];
  /** What the page can start, at the right: New booking on Today and the Schedule. */
  actions?: ReactNode;
}

/**
 * The top of each owner page: the title with its breadcrumb or context line. It stays in view while
 * the page scrolls under it. Search, the clock and the sidebar toggle are in the `AppBar`.
 */
export function PageHeader({ title, context, breadcrumb, actions }: PageHeaderProps) {
  return (
    <header className="sticky top-0 z-30 flex min-h-16 items-center gap-4 border-b border-border bg-background/80 px-6 py-3 backdrop-blur-md">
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
      {actions}
    </header>
  );
}
