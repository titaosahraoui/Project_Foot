import { useRef } from "react";

export function generateIdempotencyKey(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  return `key_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

/**
 * One idempotency key per pending command, so a retry after a network failure
 * replays the same command (CLAUDE.md rule 4). Call `settle` once the API has
 * answered with success or a definitive refusal, so the next attempt is a new command.
 */
export function useCommandKeys() {
  const keys = useRef(new Map<string, string>());
  return {
    keyFor(command: string): string {
      let key = keys.current.get(command);
      if (!key) {
        key = generateIdempotencyKey();
        keys.current.set(command, key);
      }
      return key;
    },
    settle(command: string): void {
      keys.current.delete(command);
    },
  };
}
