import { OwnerShell } from "@/components/layout/OwnerShell";
import { PageHeader } from "@/components/layout/PageHeader";

/** Today. The page body is ported in #122. */
export function HomeView() {
  return (
    <OwnerShell>
      <PageHeader title="Today's Pitch Operations" shortTitle="Today" />
      <p className="p-4 text-sm text-muted-foreground md:p-8">Today's Bookings and Needs Action arrive with #122.</p>
    </OwnerShell>
  );
}
