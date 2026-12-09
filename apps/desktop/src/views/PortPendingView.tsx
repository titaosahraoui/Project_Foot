import { OwnerShell } from "@/components/layout/OwnerShell";
import { PageHeader } from "@/components/layout/PageHeader";

/** A page whose navigation exists but whose body is not ported yet. Each porting slice replaces one. */
export function PortPendingView({ title, issue }: { title: string; issue: number }) {
  return (
    <OwnerShell>
      <PageHeader title={title} />
      <p className="p-4 text-sm text-muted-foreground md:p-8">This page is being ported from the web dashboard (#{issue}).</p>
    </OwnerShell>
  );
}
