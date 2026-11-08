"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import type { ViewerActionQueueResponse } from "@footconnect/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import {
  canAccessAdmin,
  getOwnerNavItems,
  getAdminNavItems,
  isRouteActive,
} from "@/lib/owner-navigation-items";

export function OwnerNavigation() {
  const pathname = usePathname();
  const { user } = useAuth();
  const isAdmin = canAccessAdmin(user?.roles);

  const { data: actionQueue } = useQuery<ViewerActionQueueResponse>({
    queryKey: ["viewer-action-queue"],
    queryFn: () => api.getViewerActionQueue(),
    enabled: !!user,
  });

  const pendingRequestsCount =
    actionQueue?.ownerConfirmationsPending?.length ??
    actionQueue?.items?.filter((i) => i.type === "OWNER_CONFIRMATION").length ??
    0;

  const navItems = getOwnerNavItems().map((item) => ({
    ...item,
    active: isRouteActive(item.href, pathname),
    badge: item.href === "/requests" ? pendingRequestsCount : undefined,
  }));

  const adminNavItems = getAdminNavItems(user?.roles).map((item) => ({
    ...item,
    active: isRouteActive(item.href, pathname),
  }));

  return (
    <>
      {/* Desktop Navigation Drawer */}
      <aside
        aria-label="Owner navigation drawer"
        className="hidden md:flex flex-col w-64 border-r border-white/10 bg-surface-container-lowest py-6 px-4 fixed h-full z-30"
      >
        <div className="flex items-center gap-3 px-3 mb-8">
          <div className="w-10 h-10 rounded-full bg-surface-container border border-outline/40 flex items-center justify-center font-headline text-lg font-bold text-brand shadow-[0_0_12px_rgba(195,244,0,0.25)]">
            FC
          </div>
          <div>
            <h1 className="font-headline text-xl font-bold tracking-tight text-brand leading-none m-0">
              PITCH OWNER HUB
            </h1>
            <p className="font-mono text-[10px] text-on-surface-variant tracking-wider uppercase m-0 mt-0.5">
              Pitch Operations
            </p>
          </div>
        </div>

        <nav aria-label="Main navigation" className="flex-1 flex flex-col gap-1.5">
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`min-h-[44px] flex items-center justify-between px-3.5 py-2.5 rounded-lg font-headline text-sm font-semibold tracking-wide transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                item.active
                  ? "bg-surface-container-high/80 border-l-4 border-brand text-brand"
                  : "text-on-surface-variant hover:text-white hover:bg-surface-container"
              }`}
            >
              <div className="flex items-center gap-3">
                <span>{item.icon}</span>
                <span>{item.label}</span>
              </div>
              {item.badge !== undefined && item.badge > 0 && (
                <span
                  data-testid="requests-badge"
                  className="font-mono text-xs px-2 py-0.5 rounded-full bg-brand text-on-brand font-bold"
                >
                  {item.badge}
                </span>
              )}
            </Link>
          ))}

          {/* Admin Section (Only for ADMIN role) */}
          {isAdmin && adminNavItems.length > 0 && (
            <div className="mt-4 pt-4 border-t border-white/10 flex flex-col gap-1.5">
              <span className="px-3.5 text-[10px] font-mono font-bold uppercase text-brand tracking-wider">
                Admin
              </span>
              {adminNavItems.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`min-h-[44px] flex items-center gap-3 px-3.5 py-2.5 rounded-lg font-headline text-xs font-semibold tracking-wide transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                    item.active
                      ? "bg-surface-container-high/80 border-l-4 border-brand text-brand"
                      : "text-on-surface-variant hover:text-brand hover:bg-surface-container"
                  }`}
                >
                  <span>{item.icon}</span>
                  <span>{item.label}</span>
                </Link>
              ))}
            </div>
          )}
        </nav>
      </aside>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile navigation bar"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-surface-container-lowest/95 backdrop-blur-md border-t border-white/10 px-2 py-1.5 flex items-center justify-around"
      >
        {navItems.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={`min-h-[44px] flex flex-col items-center justify-center px-3 py-1 rounded-md text-[10px] font-headline font-bold uppercase transition-all relative ${
              item.active ? "text-brand" : "text-on-surface-variant hover:text-white"
            }`}
          >
            <span className="text-base">{item.icon}</span>
            <span>{item.label}</span>
            {item.badge !== undefined && item.badge > 0 && (
              <span className="absolute top-1 right-2 w-4 h-4 rounded-full bg-brand text-on-brand font-mono text-[9px] font-extrabold flex items-center justify-center">
                {item.badge}
              </span>
            )}
          </Link>
        ))}
        {isAdmin && (
          <Link
            href="/admin/pitch-owners"
            className={`min-h-[44px] flex flex-col items-center justify-center px-3 py-1 rounded-md text-[10px] font-headline font-bold uppercase transition-all ${
              pathname.startsWith("/admin") ? "text-brand" : "text-on-surface-variant hover:text-white"
            }`}
          >
            <span className="text-base">🛡️</span>
            <span>ADMIN</span>
          </Link>
        )}
      </nav>
    </>
  );
}
