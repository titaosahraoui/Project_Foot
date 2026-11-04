import type { CreatePitchOwnerDto, CreatePitchOwnerResponse } from "@footconnect/shared";
import * as authService from "../../auth/auth.service";

/** Onboard a Pitch Owner. The temporary password is returned here only, so the Admin can pass it on. */
export function createPitchOwner(input: CreatePitchOwnerDto): Promise<CreatePitchOwnerResponse> {
  return authService.createPitchOwnerAccount(input);
}
