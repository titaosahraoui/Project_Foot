import type { ComponentProps, ReactNode } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";

/** Destructive inline alert used across Admin Pitch Owner actions. */
export function ErrorAlert({
  children,
  ...props
}: { children: ReactNode } & Omit<ComponentProps<typeof Alert>, "variant" | "className" | "children">) {
  return (
    <Alert variant="destructive" className="border-destructive/30 bg-destructive/10" {...props}>
      <AlertDescription>{children}</AlertDescription>
    </Alert>
  );
}
