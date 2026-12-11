import { Link } from "@tanstack/react-router";
import { PageHeader } from "@/components/layout/PageHeader";
import { PitchOwnersList } from "@/components/admin/pitch-owners/PitchOwnersList";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Pitch Owners: lists every Pitch Owner and lets Admins create one or issue a temporary password. */
export function PitchOwnersView() {
  return (
    <>
      <PageHeader title="Pitch Owners" />
      <div className="mx-auto w-full max-w-4xl px-4 py-8">
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm text-muted-foreground">
            Everyone who runs pitches on FootConnect. If an owner loses their password, issue a new
            temporary one.
          </p>
        </div>
        <Link
          to="/admin/pitch-owners/create"
          className={cn(
            buttonVariants({ size: "lg" }),
            "min-h-11 font-heading text-xs font-bold tracking-wider uppercase",
          )}
        >
          Create Pitch Owner
        </Link>
      </div>
      <PitchOwnersList />
      </div>
    </>
  );
}
