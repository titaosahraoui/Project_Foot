import { Link } from "@tanstack/react-router";
import { CreatePitchOwnerForm } from "@/components/admin/pitch-owners/CreatePitchOwnerForm";

/** Create Pitch Owner: provisions a Pitch Owner account and shows its one-time temporary password. */
export function CreatePitchOwnerView() {
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-8">
      <nav aria-label="Breadcrumb" className="mb-2 text-xs font-semibold text-muted-foreground">
        <Link to="/admin/pitch-owners" className="transition-colors hover:text-foreground">
          Pitch Owners
        </Link>{" "}
        <span aria-hidden="true">›</span>{" "}
        <span aria-current="page" className="text-foreground">
          Create
        </span>
      </nav>
      <div className="mb-6">
        <h1 className="font-heading text-2xl font-bold text-foreground">Create Pitch Owner</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          FootConnect opens the account and generates a temporary password. Pass it on by phone or
          WhatsApp; the owner chooses a new password at first sign-in.
        </p>
      </div>
      <CreatePitchOwnerForm />
    </div>
  );
}
