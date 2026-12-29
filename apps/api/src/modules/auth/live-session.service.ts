import { HttpError } from "../../middleware/error-handler";
import type { TransactionContext } from "../../lib/transaction";
import * as repo from "./auth.repository";

/**
 * Refuses unless this session can still be renewed, and holds off ending it until the transaction
 * ends. An access token keeps working for a few minutes after its session was renewed; that isn't
 * enough here. In its own file because `auth.service` calls the modules that need this.
 */
export async function assertSessionLive(
  userId: string,
  sessionId: string,
  tx: TransactionContext,
): Promise<void> {
  if (!(await repo.lockLiveSession(userId, sessionId, tx))) {
    throw new HttpError(401, "This session has ended. Sign in again.", "UNAUTHENTICATED");
  }
}
