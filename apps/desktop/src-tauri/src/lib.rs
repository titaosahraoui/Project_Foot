mod credentials;
mod tray;

use credentials::Credentials;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  let store = windows_native_keyring_store::Store::new()
    .expect("Windows Credential Manager is not available");

  let mut context = tauri::generate_context!();
  if tauri::is_dev() {
    // One instance per identifier: without its own, `tauri dev` would only open the installed app.
    context.config_mut().identifier.push_str(".dev");
    // Start with Windows is registered under this name: keep off the installed app's entry.
    context.package_info_mut().name.push_str(" (dev)");
  }

  tauri::Builder::default()
    // First, so a second start hands over to the running app before anything else happens.
    .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
      tray::open_window(app)
    }))
    .plugin(tauri_plugin_updater::Builder::new().build())
    .plugin(tauri_plugin_process::init())
    .plugin(tauri_plugin_notification::init())
    .plugin(tauri_plugin_autostart::Builder::new().build())
    // The app can write only where the owner chooses: the save dialog adds that one file to what fs allows.
    .plugin(tauri_plugin_fs::init())
    .plugin(tauri_plugin_dialog::init())
    .manage(Credentials(store))
    .setup(|app| Ok(tray::create(app)?))
    .invoke_handler(tauri::generate_handler![
      credentials::get_refresh_token,
      credentials::set_refresh_token,
      credentials::delete_refresh_token,
    ])
    .run(context)
    .expect("error while running FootConnect Dashboard");
}
