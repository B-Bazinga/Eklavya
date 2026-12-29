#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod files;
mod wire;

use tauri::{AppHandle, Emitter, Manager, State, WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent, webview::{NewWindowResponse, PermissionKind, PermissionResponse}};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};
use tauri_plugin_opener::OpenerExt;
use wire::Wire;

// ---- the key ---------------------------------------------------------------
// Windows keeps it, encrypted for this user. The page can set it, but never read it.

fn drawer() -> keyring::Result<keyring::Entry> {
    keyring::Entry::new("Eklavya", "sarvam-key")
}

#[tauri::command]
fn has_key(wire: State<'_, Wire>) -> bool {
    !wire.key.lock().unwrap().is_empty()
}

/// Answers whether there is a key now.
#[tauri::command]
fn set_key(key: String, wire: State<'_, Wire>) -> bool {
    let key = key.trim();
    // Only what can stand in a header.
    if key.len() > 500 || !key.chars().all(|c| c.is_ascii_graphic()) {
        return false;
    }
    let kept = drawer().and_then(|d| match key {
        "" => d.delete_credential(),
        _ => d.set_password(key),
    });
    if kept.is_err() && !key.is_empty() {
        return false;
    }
    *wire.key.lock().unwrap() = key.into();
    !key.is_empty()
}

// ---- the log ---------------------------------------------------------------
// What the app did, line by line, on this computer only. The older half goes when it gets long.

const LOG_MOST: u64 = 4_000_000;

fn log_file(app: &AppHandle) -> Option<std::path::PathBuf> {
    let dir = app.path().app_log_dir().ok()?;
    std::fs::create_dir_all(&dir).ok()?;
    Some(dir.join("eklavya.log"))
}

#[tauri::command]
async fn journal(lines: Vec<String>, app: AppHandle) -> Result<(), String> {
    use std::io::Write;
    let path = log_file(&app).ok_or("No place for the log")?;
    if std::fs::metadata(&path).is_ok_and(|m| m.len() > LOG_MOST) {
        let _ = std::fs::rename(&path, path.with_extension("old.log"));
    }
    let mut file = std::fs::OpenOptions::new().create(true).append(true).open(path).map_err(|e| e.to_string())?;
    let text: String = lines.iter().map(|l| l.replace(['\r', '\n'], " ") + "\n").collect();
    file.write_all(text.as_bytes()).map_err(|e| e.to_string())
}

#[tauri::command]
fn forget_journal(app: AppHandle) {
    if let Some(path) = log_file(&app) {
        let _ = std::fs::remove_file(path.with_extension("old.log"));
        let _ = std::fs::remove_file(path);
    }
}

// ---- the window ------------------------------------------------------------

fn front(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
    }
}

fn ours(url: &tauri::Url) -> bool {
    url.host_str() == Some("tauri.localhost")
}

/// A window that nobody sees gives its spare memory back. A lesson that is heard goes on.
#[cfg(windows)]
fn memory(window: &WebviewWindow, low: bool) {
    use webview2_com::Microsoft::Web::WebView2::Win32::*;
    use windows_core::Interface;
    let _ = window.with_webview(move |view| unsafe {
        if let Ok(core) = view.controller().CoreWebView2().and_then(|c| c.cast::<ICoreWebView2_19>()) {
            let _ = core.SetMemoryUsageTargetLevel(if low { COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW } else { COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL });
        }
    });
}

fn main() {
    let key = drawer().and_then(|d| d.get_password()).unwrap_or_default();
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| front(app)))
        // Links go through on_new_window below. The plugin would catch the click first, and the page has no right to ask it.
        .plugin(tauri_plugin_opener::Builder::new().open_js_links_on_click(false).build())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .manage(Wire::new(key))
        .manage(files::Writing::default())
        .invoke_handler(tauri::generate_handler![has_key, set_key, journal, forget_journal, files::folder, files::choose_folder, files::reset_folder, files::keep, files::show_file, wire::call, wire::upload, wire::stop, wire::socket, wire::say, wire::hang_up])
        .on_page_load(|view, load| {
            if load.event() == tauri::webview::PageLoadEvent::Started {
                wire::forget(&view.state::<Wire>());
            }
        })
        .setup(|app| {
            let handle = app.handle().clone();
            let window = WebviewWindowBuilder::new(app, "main", WebviewUrl::App("learn.html".into()))
                .title("Eklavya")
                .inner_size(1360.0, 860.0)
                .min_inner_size(380.0, 520.0)
                .center()
                // Never larger than the screen without its taskbar.
                .prevent_overflow()
                // The bar of the page is the title bar.
                .decorations(false)
                .shadow(true)
                .background_color(tauri::window::Color(252, 253, 253, 255))
                .use_https_scheme(true)
                // Files are dropped on the page, not on the window.
                .disable_drag_drop_handler()
                // The voice goes on when the window is behind others. And the page is painted by the processor:
                // that takes a third less memory, and a board of ink lines is quick to paint. The feather still uses the graphics card.
                .additional_browser_args("--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection --disable-background-timer-throttling --disable-renderer-backgrounding --disable-gpu-rasterization")
                // Windows itself decides about the microphone in its settings. Nothing else is needed.
                .on_permission_request(|_, kind| match kind {
                    PermissionKind::Microphone | PermissionKind::AutomaticDownloads => PermissionResponse::Allow,
                    _ => PermissionResponse::Deny,
                })
                .on_navigation(ours)
                .on_new_window(move |url, _| {
                    if url.scheme() == "https" && !ours(&url) {
                        let _ = handle.opener().open_url(url.as_str(), None::<&str>);
                    }
                    NewWindowResponse::Deny
                })
                .visible(!std::env::args().any(|a| a == "--hidden"))
                .build()?;
            #[cfg(windows)]
            {
                let w = window.clone();
                let was = std::sync::atomic::AtomicBool::new(false);
                window.on_window_event(move |event| {
                    if let WindowEvent::Resized(_) = event {
                        let low = w.is_minimized().unwrap_or(false);
                        if was.swap(low, std::sync::atomic::Ordering::Relaxed) != low {
                            memory(&w, low);
                        }
                    }
                });
            }
            // The talk key works while another program is in front. If something else has it already, only the space key is left.
            let _ = app.global_shortcut().on_shortcut("Ctrl+Shift+E", |app, _, event| {
                if event.state == ShortcutState::Pressed {
                    front(app);
                    let _ = app.emit("talk", ());
                }
            });
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("Eklavya could not start");
}
