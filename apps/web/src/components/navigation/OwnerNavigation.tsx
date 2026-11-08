"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import type { ViewerActionQueueResponse } from "@footconnect/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";

export function OwnerNavigation() {
  const pathname = usePathname();
  const { user } = useAuth();
  const isAdmin = user?.roles?.includes("ADMIN") ?? false;

  const { data: actionQueue } = useQuery<ViewerActionQueueResponse>({
    queryKey: ["viewer-action-queue"],
    queryFn: () => api.getViewerActionQueue(),
    enabled: !!user,
    refetchInterval: 15000,
  });

  const pendingRequestsCount =
    actionQueue?.ownerConfirmationsPending?.length ??
    actionQueue?.items?.filter((i) => i.type === "OWNER_CONFIRMATION").length ??
    0;

  const navItems = [
    {
      label: "TODAY",
      href: "/",
      icon: "⚡",
      active: pathname === "/",
    },
    {
      label: "REQUESTS",
      href: "/requests",
      icon: "📋",
      active: pathname.startsWith("/requests"),
      badge: pendingRequestsCount,
    },
    {
      label: "SCHEDULE",
      href: "/schedule",
      icon: "📅",
      active: pathname.startsWith("/schedule"),
    },
    {
      label: "PITCHES",
      href: "/pitches",
      icon: "🏟️",
      active: pathname.startsWith("/pitches"),
    },
  ];

  return (
    <>
      {/* Desktop Navigation Drawer */}
      <aside
        aria-label="Owner navigation drawer"
        className="hidden md:flex flex-col w-64 border-r border-white/10 bg-[#0c0f0d] py-6 px-4 fixed h-full z-30"
      >
        <div className="flex items-center gap-3 px-3 mb-8">
          <div className="w-10 h-10 rounded-full bg-[#1d201e] border border-[#8e9379]/40 flex items-center justify-center font-headline text-lg font-bold text-[#c3f400] shadow-[0_0_12px_rgba(195,244,0,0.25)]">
            FC
          </div>
          <div>
            <h1 className="font-headline text-xl font-bold tracking-tight text-[#c3f400] leading-none m-0">
              ARENA HUB
            </h1>
            <p className="font-mono text-[10px] text-[#c4c9ac] tracking-wider uppercase m-0 mt-0.5">
              Pitch Operations
            </p>
          </div>
        </div>

        <nav aria-label="Main navigation" className="flex-1 flex flex-col gap-1.5">
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`min-h-[44px] flex items-center justify-between px-3.5 py-2.5 rounded-lg font-headline text-sm font-semibold tracking-wide transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c3f400] ${
                item.active
                  ? "bg-[#272b29]/80 border-l-4 border-[#c3f400] text-[#c3f400]"
                  : "text-[#c4c9ac] hover:text-white hover:bg-[#1d201e]"
              }`}
            >
              <div className="flex items-center gap-3">
                <span>{item.icon}</span>
                <span>{item.label}</span>
              </div>
              {item.badge !== undefined && item.badge > 0 && (
                <span
                  data-testid="requests-badge"
                  className="font-mono text-xs px-2 py-0.5 rounded-full bg-[#c3f400] text-[#161e00] font-bold"
                >
                  {item.badge}
                </span>
              )}
            </Link>
          ))}

          {/* Admin Section (Only for ADMIN role) */}
          {isAdmin && (
            <div className="mt-4 pt-4 border-t border-white/10 flex flex-col gap-1.5">
              <span className="px-3.5 text-[10px] font-mono font-bold uppercase text-[#c3f400] tracking-wider">
                Admin
              </span>
              <Link
                href="/admin/pitch-owners"
                className={`min-h-[44px] flex items-center gap-3 px-3.5 py-2.5 rounded-lg font-headline text-xs font-semibold tracking-wide transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c3f400] ${
                  pathname.startsWith("/admin/pitch-owners")
                    ? "bg-[#272b29]/80 border-l-4 border-[#c3f400] text-[#c3f400]"
                    : "text-[#c4c9ac] hover:text-[#c3f400] hover:bg-[#1d201e]"
                }`}
              >
                <span>👥</span>
                <span>PITCH OWNERS</span>
              </Link>
              <Link
                href="/admin/disputes"
                className={`min-h-[44px] flex items-center gap-3 px-3.5 py-2.5 rounded-lg font-headline text-xs font-semibold tracking-wide transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c3f400] ${
                  pathname.startsWith("/admin/disputes") || pathname.startsWith("/admin/match-disputes")
                    ? "bg-[#272b29]/80 border-l-4 border-[#c3f400] text-[#c3f400]"
                    : "text-[#c4c9ac] hover:text-[#ffb200] hover:bg-[#1d201e]"
                }`}
              >
                <span>⚖️</span>
                <span>DISPUTES</span>
              </Link>
            </div>
          )}
        </nav>
      </aside>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile navigation bar"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-[#0c0f0d]/95 backdrop-blur-md border-t border-white/10 px-2 py-1.5 flex items-center justify-around"
      >
        {navItems.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={`min-h-[44px] flex flex-col items-center justify-center px-3 py-1 rounded-md text-[10px] font-headline font-bold uppercase transition-all relative ${
              item.active ? "text-[#c3f400]" : "text-[#c4c9ac] hover:text-white"
            }`}
          >
            <span className="text-base">{item.icon}</span>
            <span>{item.label}</span>
            {item.badge !== undefined && item.badge > 0 && (
              <span className="absolute top-1 right-2 w-4 h-4 rounded-full bg-[#c3f400] text-[#161e00] font-mono text-[9px] font-extrabold flex items-center justify-center">
                {item.badge}
              </span>
            )}
          </Link>
        ))}
        {isAdmin && (
          <Link
            href="/admin/pitch-owners"
            className={`min-h-[44px] flex flex-col items-center justify-center px-3 py-1 rounded-md text-[10px] font-headline font-bold uppercase transition-all ${
              pathname.startsWith("/admin") ? "text-[#c3f400]" : "text-[#c4c9ac] hover:text-white"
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
