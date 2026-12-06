fn main() {
  // Declaring the app's commands makes them subject to capabilities: the webview may call only
  // those that capabilities/default.json allows.
  tauri_build::try_build(tauri_build::Attributes::new().app_manifest(
    tauri_build::AppManifest::new().commands(&[
      "get_refresh_token",
      "set_refresh_token",
      "delete_refresh_token",
    ]),
  ))
  .expect("failed to run tauri-build");
}
