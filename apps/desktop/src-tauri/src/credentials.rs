//! The refresh token in Windows Credential Manager (#110). The webview reaches it only through
//! these three commands, called from `src/lib/credentials.ts`. Each token is stored under the
//! service `FootConnect` and an account named after the API host, so dev, test and pilot builds on
//! the same Windows user never overwrite each other's session.

use std::sync::Arc;

use keyring_core::{CredentialStore, Entry, Error};
use tauri::State;

const SERVICE: &str = "FootConnect";

/// The credential store the commands use: Windows Credential Manager in the app, a mock in tests.
pub struct Credentials(pub Arc<CredentialStore>);

fn entry(store: &Arc<CredentialStore>, account: &str) -> Result<Entry, String> {
    if account.trim().is_empty() {
        return Err("The credential account (API host) is empty.".into());
    }
    Entry::new_in_store(store, SERVICE, account).map_err(|e| e.to_string())
}

pub fn read(store: &Arc<CredentialStore>, account: &str) -> Result<Option<String>, String> {
    match entry(store, account)?.get_password() {
        Ok(token) => Ok(Some(token)),
        Err(Error::NoEntry) => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

pub fn write(store: &Arc<CredentialStore>, account: &str, token: &str) -> Result<(), String> {
    entry(store, account)?.set_password(token).map_err(|e| e.to_string())
}

pub fn remove(store: &Arc<CredentialStore>, account: &str) -> Result<(), String> {
    match entry(store, account)?.delete_credential() {
        Ok(()) | Err(Error::NoEntry) => Ok(()),
        Err(e) => Err(e.to_string()),
    }
}

#[tauri::command]
pub fn get_refresh_token(
    credentials: State<'_, Credentials>,
    account: String,
) -> Result<Option<String>, String> {
    read(&credentials.0, &account)
}

#[tauri::command]
pub fn set_refresh_token(
    credentials: State<'_, Credentials>,
    account: String,
    token: String,
) -> Result<(), String> {
    write(&credentials.0, &account, &token)
}

#[tauri::command]
pub fn delete_refresh_token(credentials: State<'_, Credentials>, account: String) -> Result<(), String> {
    remove(&credentials.0, &account)
}

#[cfg(test)]
mod tests {
    use super::*;
    use keyring_core::mock;

    fn store() -> Arc<CredentialStore> {
        mock::Store::new().expect("mock store")
    }

    #[test]
    fn reads_nothing_before_a_token_is_stored() {
        assert_eq!(read(&store(), "localhost:4000"), Ok(None));
    }

    #[test]
    fn stores_reads_and_replaces_a_token() {
        let store = store();
        write(&store, "localhost:4000", "first").unwrap();
        write(&store, "localhost:4000", "rotated").unwrap();
        assert_eq!(read(&store, "localhost:4000"), Ok(Some("rotated".into())));
    }

    #[test]
    fn keeps_each_api_host_separate() {
        let store = store();
        write(&store, "localhost:4000", "dev").unwrap();
        write(&store, "api.footconnect.dz", "pilot").unwrap();
        assert_eq!(read(&store, "localhost:4000"), Ok(Some("dev".into())));
        assert_eq!(read(&store, "api.footconnect.dz"), Ok(Some("pilot".into())));
    }

    #[test]
    fn deletes_a_token_and_deleting_again_is_fine() {
        let store = store();
        write(&store, "localhost:4000", "token").unwrap();
        remove(&store, "localhost:4000").unwrap();
        assert_eq!(read(&store, "localhost:4000"), Ok(None));
        assert_eq!(remove(&store, "localhost:4000"), Ok(()));
    }

    #[test]
    fn refuses_an_empty_account() {
        assert!(read(&store(), " ").is_err());
    }
}
