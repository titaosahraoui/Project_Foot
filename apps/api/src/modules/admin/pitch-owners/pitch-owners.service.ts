import type {
  CreatePitchOwnerDto,
  CreatePitchOwnerResponse,
  PitchOwnerListResponse,
  ResetPitchOwnerPasswordResponse,
} from "@footconnect/shared";
import * as authService from "../../auth/auth.service";

/** Onboard a Pitch Owner. The temporary password is returned here only, so the Admin can pass it on. */
export function createPitchOwner(input: CreatePitchOwnerDto): Promise<CreatePitchOwnerResponse> {
  return authService.createPitchOwnerAccount(input);
}

export function listPitchOwners(): Promise<PitchOwnerListResponse> {
  return authService.listPitchOwnerAccounts();
}

/** Issue a new temporary password to a Pitch Owner who lost theirs. Shown once; signs them out everywhere. */
export function resetPitchOwnerPassword(id: string): Promise<ResetPitchOwnerPasswordResponse> {
  return authService.resetPitchOwnerPassword(id);
}
