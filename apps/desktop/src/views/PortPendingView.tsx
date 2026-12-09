import { OwnerShell } from "@/components/layout/OwnerShell";
import { PageHeader } from "@/components/layout/PageHeader";

/** A page whose navigation exists but whose body is not ported yet. Each porting slice replaces one. */
export function PortPendingView({ title, issue, nested }: { title: string; issue: number; nested?: boolean }) {
  if (nested) {
    return (
      <div className="mx-auto w-full max-w-4xl space-y-2 px-4 py-8">
        <h1 className="font-heading text-2xl font-bold text-foreground uppercase">{title}</h1>
        <p className="text-sm text-muted-foreground">This page is being ported from the web dashboard (#{issue}).</p>
      </div>
    );
  }
  return (
    <OwnerShell>
      <PageHeader title={title} />
      <p className="p-4 text-sm text-muted-foreground md:p-8">This page is being ported from the web dashboard (#{issue}).</p>
    </OwnerShell>
  );
}
