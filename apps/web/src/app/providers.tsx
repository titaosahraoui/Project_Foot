"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { RequirePasswordChange } from "@/components/common/RequirePasswordChange";
import { AuthProvider } from "@/lib/auth-context";

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(() => new QueryClient());
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <RequirePasswordChange>{children}</RequirePasswordChange>
      </AuthProvider>
    </QueryClientProvider>
  );
}
