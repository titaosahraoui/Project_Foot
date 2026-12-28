use tauri::{
  App, AppHandle, Emitter, Manager,
  menu::{Menu, MenuItem},
  tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
};

/// The icon next to the clock. It lives in Rust, not in the page, so FootConnect can always be opened
/// and quit from it. Whether closing the window hides it is the page's decision (`appWindow.ts`).
pub fn create(app: &App) -> tauri::Result<()> {
  let open = MenuItem::with_id(app, "open", "Open", true, None::<&str>)?;
  let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;

  let mut tray = TrayIconBuilder::new()
    .tooltip("FootConnect Dashboard")
    .menu(&Menu::with_items(app, &[&open, &quit])?)
    .show_menu_on_left_click(false)
    .on_menu_event(|app, event| match event.id().as_ref() {
      "open" => open_window(app),
      "quit" => app.exit(0),
      _ => {}
    })
    .on_tray_icon_event(|tray, event| {
      if let TrayIconEvent::Click {
        button: MouseButton::Left,
        button_state: MouseButtonState::Up,
        ..
      } = event
      {
        open_window(tray.app_handle());
      }
    });
  if let Some(icon) = app.default_window_icon() {
    tray = tray.icon(icon.clone());
  }
  tray.build(app)?;
  Ok(())
}

/// Brings the window to the front, whether it is hidden, minimised or behind another one, and tells
/// the page (`hideOnClose` in `appWindow.ts`).
pub fn open_window(app: &AppHandle) {
  if let Some(window) = app.get_webview_window("main") {
    let _ = window.show();
    let _ = window.unminimize();
    let _ = window.set_focus();
    let _ = window.emit("opened", ());
  }
}
