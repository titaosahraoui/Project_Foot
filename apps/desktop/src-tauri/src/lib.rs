mod credentials;

use credentials::Credentials;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  let store = windows_native_keyring_store::Store::new()
    .expect("Windows Credential Manager is not available");

  tauri::Builder::default()
    .plugin(tauri_plugin_updater::Builder::new().build())
    .plugin(tauri_plugin_process::init())
    .plugin(tauri_plugin_notification::init())
    .manage(Credentials(store))
    .invoke_handler(tauri::generate_handler![
      credentials::get_refresh_token,
      credentials::set_refresh_token,
      credentials::delete_refresh_token,
    ])
    .run(tauri::generate_context!())
    .expect("error while running FootConnect Dashboard");
}
