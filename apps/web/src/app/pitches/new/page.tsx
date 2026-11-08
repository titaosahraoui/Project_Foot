"use client";

import Link from "next/link";
import { OwnerNavigation } from "@/components/navigation/OwnerNavigation";
import { NewPitchForm } from "@/components/pitches/NewPitchForm";

export default function NewPitchPage() {
  return (
    <div className="flex min-h-screen bg-[#0A0F0A] bg-grid-pattern">
      <OwnerNavigation />

      <main id="main-content" className="flex-1 md:pl-64 flex flex-col min-h-screen pb-20 md:pb-8">
        <header className="h-16 border-b border-white/5 bg-[#111412]/80 backdrop-blur-md px-6 flex items-center justify-between sticky top-0 z-20">
          <div className="flex items-center gap-2 text-xs font-mono text-[#c4c9ac]">
            <Link href="/pitches" className="hover:text-white transition-colors">
              Pitches
            </Link>
            <span>/</span>
            <span className="text-white font-bold">New Pitch</span>
          </div>

          <Link
            href="/pitches"
            className="min-h-[44px] inline-flex items-center gap-1.5 text-xs font-headline font-semibold uppercase tracking-wider text-[#c4c9ac] hover:text-white transition-colors"
          >
            Cancel
          </Link>
        </header>

        <NewPitchForm />
      </main>
    </div>
  );
}
