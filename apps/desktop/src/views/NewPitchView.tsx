import { useState } from "react";
import { OwnerShell } from "@/components/layout/OwnerShell";
import { PageHeader } from "@/components/layout/PageHeader";
import { INITIAL_NEW_PITCH, NewPitchForm } from "@/components/pitches/NewPitchForm";
import { PitchPreviewCard } from "@/components/pitches/PitchPreviewCard";
import type { NewPitchForm as NewPitchFormValues } from "@/lib/pitchForm";

/** New Pitch: creates a Pitch with its first Game Options, then opens its Operating Hours. */
export function NewPitchView() {
  const [form, setForm] = useState<NewPitchFormValues>(INITIAL_NEW_PITCH);
  return (
    <OwnerShell>
      <PageHeader title="New Pitch" breadcrumb={[{ label: "Pitches", to: "/pitches" }, { label: "New Pitch" }]} />
      <div className="grid w-full items-start gap-8 p-4 md:p-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="max-w-3xl">
          <NewPitchForm form={form} onChange={setForm} />
        </div>
        <aside className="lg:sticky lg:top-6">
          <PitchPreviewCard form={form} />
        </aside>
      </div>
    </OwnerShell>
  );
}
