import { OwnerShell } from "@/components/layout/OwnerShell";
import { PageHeader } from "@/components/layout/PageHeader";
import { NewPitchForm } from "@/components/pitches/NewPitchForm";
import { PitchBreadcrumb } from "@/components/pitches/PitchBreadcrumb";

/** New Pitch: creates a Pitch with its first Game Options, then opens its page. */
export function NewPitchView() {
  return (
    <OwnerShell>
      <PageHeader title="New Pitch" />
      <div className="mx-auto w-full max-w-3xl space-y-6 p-4 md:p-8">
        <PitchBreadcrumb current="New Pitch" />
        <div>
          <h2 className="font-heading text-2xl font-bold tracking-wider text-foreground uppercase">Add New Pitch</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Create a Pitch profile, configure booking rules (Buffer and Lead Time), and set your initial Game Options.
          </p>
        </div>
        <NewPitchForm />
      </div>
    </OwnerShell>
  );
}
