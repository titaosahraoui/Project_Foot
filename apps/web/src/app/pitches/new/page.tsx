"use client";

import Link from "next/link";
import { OwnerShell } from "@/components/navigation/OwnerShell";
import { NewPitchForm } from "@/components/pitches/NewPitchForm";

export default function NewPitchPage() {
  return (
    <OwnerShell>
        <header className="h-16 border-b border-white/5 bg-surface/80 backdrop-blur-md px-6 flex items-center justify-between sticky top-0 z-20">
          <div className="flex items-center gap-2 text-xs font-mono text-on-surface-variant">
            <Link href="/pitches" className="hover:text-white transition-colors">
              Pitches
            </Link>
            <span>/</span>
            <span className="text-white font-bold">New Pitch</span>
          </div>

          <Link
            href="/pitches"
            className="min-h-[44px] inline-flex items-center gap-1.5 text-xs font-headline font-semibold uppercase tracking-wider text-on-surface-variant hover:text-white transition-colors"
          >
            Cancel
          </Link>
        </header>

        <NewPitchForm />
      </OwnerShell>
  );
}
