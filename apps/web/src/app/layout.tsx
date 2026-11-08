import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "./providers";

export const metadata: Metadata = {
  title: "FootConnect — Pitch Owner Hub",
  description: "Stadium-at-Night infrastructure and Booking management for amateur football arena owners.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className="h-full dark antialiased"
      style={{ colorScheme: "dark" }}
    >
      <body className="min-h-full bg-[#0A0F0A] text-[#e1e3e0] flex flex-col selection:bg-[#c3f400] selection:text-[#161e00]">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:px-4 focus:py-2.5 focus:bg-[#c3f400] focus:text-[#0A0F0A] focus:font-headline focus:font-bold focus:uppercase focus:tracking-wider focus:rounded-md focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-white"
        >
          Skip to main content
        </a>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
