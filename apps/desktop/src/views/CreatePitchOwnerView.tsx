import { PageHeader } from "@/components/layout/PageHeader";
import { CreatePitchOwnerForm } from "@/components/admin/pitch-owners/CreatePitchOwnerForm";

/** Create Pitch Owner: provisions a Pitch Owner account and shows its one-time temporary password. */
export function CreatePitchOwnerView() {
  return (
    <>
      <PageHeader
        title="Create Pitch Owner"
        breadcrumb={[{ label: "Pitch Owners", to: "/admin/pitch-owners" }, { label: "Create Pitch Owner" }]}
      />
      <div className="mx-auto w-full max-w-2xl px-4 py-8">
      <div className="mb-6">
        <p className="text-sm text-muted-foreground">
          FootConnect opens the account and generates a temporary password. Pass it on by phone or
          WhatsApp; the owner chooses a new password at first sign-in.
        </p>
      </div>
      <CreatePitchOwnerForm />
      </div>
    </>
  );
}
