import { useRef } from "react";

interface UuidSource {
  randomUUID?: () => string;
}

/**
 * A fresh idempotency key. `crypto.randomUUID` is used when the runtime has it; otherwise a
 * non-UUID key (the API accepts any opaque string). `source` exists so tests can exercise both.
 */
export function generateIdempotencyKey(source: UuidSource | null = globalThis.crypto): string {
  if (typeof source?.randomUUID === "function") return source.randomUUID();
  return `key_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

/**
 * One idempotency key per pending command, so a retry after a network failure replays the same
 * command (CLAUDE.md rule 4). Call `settle` once the API has answered with success or a definitive
 * refusal (`STATE_CONFLICT`), so the next attempt is a new command. Keep the key on any other error.
 */
export function createCommandKeys() {
  const keys = new Map<string, string>();
  return {
    keyFor(command: string): string {
      let key = keys.get(command);
      if (!key) {
        key = generateIdempotencyKey();
        keys.set(command, key);
      }
      return key;
    },
    settle(command: string): void {
      keys.delete(command);
    },
  };
}

/** `createCommandKeys` that lives as long as the component. */
export function useCommandKeys() {
  const ref = useRef<ReturnType<typeof createCommandKeys>>(null);
  ref.current ??= createCommandKeys();
  return ref.current;
}
