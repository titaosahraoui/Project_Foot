import { invoke } from "@tauri-apps/api/core";

/**
 * The refresh token in Windows Credential Manager, through the three commands in
 * `src-tauri/src/credentials.rs`. This is the only file that calls `invoke`.
 */
export interface CredentialStore {
  get(): Promise<string | null>;
  set(token: string): Promise<void>;
  delete(): Promise<void>;
}

type Invoke = (command: string, args: Record<string, unknown>) => Promise<unknown>;

/**
 * The Credential Manager account a token is stored under: the API's host, so dev, test and pilot
 * builds on the same Windows user never overwrite each other's session.
 */
export function credentialAccount(apiBaseUrl: string): string {
  return new URL(apiBaseUrl).host;
}

export function createCredentialStore(apiBaseUrl: string, call: Invoke = invoke): CredentialStore {
  const account = credentialAccount(apiBaseUrl);
  return {
    get: async () => ((await call("get_refresh_token", { account })) as string | null) ?? null,
    set: async (token) => {
      await call("set_refresh_token", { account, token });
    },
    delete: async () => {
      await call("delete_refresh_token", { account });
    },
  };
}
