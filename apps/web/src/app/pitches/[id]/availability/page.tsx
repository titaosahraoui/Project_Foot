"use client";

import { use, useEffect } from "react";
import { useRouter } from "next/navigation";

export default function PitchAvailabilityRedirectPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();

  useEffect(() => {
    router.replace(`/pitches/${id}?tab=operating-hours-closures`);
  }, [id, router]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#0A0F0A] text-[#c4c9ac] text-xs font-mono">
      <span>Redirecting to Operating Hours & Closures...</span>
    </div>
  );
}
