//! Where downloads go. The page says what a file is called, never where on the computer it is written:
//! the folder is chosen in a window of Windows, and everything stays inside it.

use percent_encoding::percent_decode_str;
use std::{fs, io::Write, path::{Path, PathBuf}, sync::Mutex, collections::HashMap};
use tauri::{AppHandle, Manager, State, ipc::{InvokeBody, Request}};
use tauri_plugin_opener::OpenerExt;

/// Files that are being written, by the number the page gave them.
#[derive(Default)]
pub struct Writing(Mutex<HashMap<String, PathBuf>>);

fn note(app: &AppHandle) -> Option<PathBuf> {
    let dir = app.path().app_config_dir().ok()?;
    fs::create_dir_all(&dir).ok()?;
    Some(dir.join("folder.txt"))
}

fn base(app: &AppHandle) -> Result<PathBuf, String> {
    if let Some(own) = note(app).and_then(|n| fs::read_to_string(n).ok()) {
        let own = PathBuf::from(own.trim());
        if own.is_absolute() {
            return Ok(own);
        }
    }
    app.path().download_dir().map(|d| d.join("Eklavya")).map_err(|e| e.to_string())
}

/// A name that Windows accepts, and that leads nowhere else.
fn clean(name: &str) -> String {
    let name: String = name.chars().map(|c| if c.is_control() || r#"\/:*?"<>|"#.contains(c) { ' ' } else { c }).take(180).collect();
    let name = name.trim().trim_matches(['.', ' ']);
    let stem = name.split('.').next().unwrap_or("").trim().to_ascii_uppercase();
    let taken = ["CON", "PRN", "AUX", "NUL"].contains(&stem.as_str()) || (stem.len() == 4 && (stem.starts_with("COM") || stem.starts_with("LPT")) && stem.ends_with(|c: char| c.is_ascii_digit()));
    if name.is_empty() { "Lesson".into() } else if taken { format!("_{name}") } else { name.into() }
}

/// Never writes over something that is there already.
fn free(dir: &Path, name: &str) -> PathBuf {
    let (stem, end) = name.rsplit_once('.').map_or((name, String::new()), |(s, e)| (s, format!(".{e}")));
    (1..).map(|n| dir.join(if n == 1 { name.into() } else { format!("{stem} ({n}){end}") })).find(|p| !p.exists()).unwrap()
}

#[tauri::command]
pub fn folder(app: AppHandle) -> Result<String, String> {
    base(&app).map(|p| p.display().to_string())
}

#[tauri::command]
pub async fn choose_folder(app: AppHandle) -> Result<Option<String>, String> {
    let mut ask = rfd::AsyncFileDialog::new().set_title("Folder for downloads from Eklavya");
    if let Some(window) = app.get_webview_window("main") {
        ask = ask.set_parent(&window);
    }
    let start = base(&app)?;
    if let Some(there) = start.ancestors().find(|p| p.is_dir()) {
        ask = ask.set_directory(there);
    }
    let Some(chosen) = ask.pick_folder().await else { return Ok(None) };
    let path = chosen.path().to_path_buf();
    // A place where nothing can be written is found out now, and not after a podcast was made.
    let probe = path.join(".eklavya-probe");
    fs::write(&probe, b"").map_err(|e| e.to_string())?;
    let _ = fs::remove_file(probe);
    fs::write(note(&app).ok_or("No place for the setting")?, path.display().to_string()).map_err(|e| e.to_string())?;
    Ok(Some(path.display().to_string()))
}

#[tauri::command]
pub fn reset_folder(app: AppHandle) {
    if let Some(n) = note(&app) {
        let _ = fs::remove_file(n);
    }
}

/// One piece of a file. Answers with its path after the last one, and with nothing before.
#[tauri::command]
pub async fn keep(request: Request<'_>, app: AppHandle, writing: State<'_, Writing>) -> Result<String, String> {
    let InvokeBody::Raw(bytes) = request.body() else { return Err("No file".into()) };
    let head = |name: &str| request.headers().get(name).and_then(|v| v.to_str().ok()).map(|v| percent_decode_str(v).decode_utf8_lossy().into_owned()).unwrap_or_default();
    let id = head("x-id");
    if head("x-first") == "1" {
        let mut dir = base(&app)?;
        for part in head("x-dir").split('/').filter(|p| !p.trim().is_empty()).take(2) {
            dir.push(clean(part));
        }
        fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
        let path = free(&dir, &clean(&head("x-name")));
        fs::File::create(half(&path)).map_err(|e| e.to_string())?;
        writing.0.lock().unwrap().insert(id.clone(), path);
    }
    let path = writing.0.lock().unwrap().get(&id).cloned().ok_or("Unknown file")?;
    fs::OpenOptions::new().append(true).open(half(&path)).and_then(|mut f| f.write_all(bytes)).map_err(|e| e.to_string())?;
    if head("x-last") != "1" {
        return Ok(String::new());
    }
    writing.0.lock().unwrap().remove(&id);
    fs::rename(half(&path), &path).map_err(|e| e.to_string())?;
    Ok(path.display().to_string())
}

/// The name it has until it is complete.
fn half(path: &Path) -> PathBuf {
    let mut name = path.file_name().unwrap_or_default().to_owned();
    name.push(".part");
    path.with_file_name(name)
}

/// Shows a saved file in the Explorer, or the folder itself. Nothing outside of it.
#[tauri::command]
pub fn show_file(path: String, app: AppHandle) -> Result<(), String> {
    let base = base(&app)?;
    if path.is_empty() {
        fs::create_dir_all(&base).map_err(|e| e.to_string())?;
        return app.opener().open_path(base.display().to_string(), None::<&str>).map_err(|e| e.to_string());
    }
    let (file, base) = (fs::canonicalize(path).map_err(|e| e.to_string())?, fs::canonicalize(base).map_err(|e| e.to_string())?);
    if !file.starts_with(base) {
        return Err("Not a file of Eklavya".into());
    }
    app.opener().reveal_item_in_dir(file).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn names_stay_inside_the_folder() {
        let name = clean("..\\..\\Windows/x: a?.html");
        assert!(!name.contains(['\\', '/', ':', '?']) && !name.starts_with(".."), "{name}");
        assert_eq!(clean(".."), "Lesson");
        assert_eq!(clean("con.txt"), "_con.txt");
        assert_eq!(clean("आकाश नीला क्यों है - Podcast (Hindi).m4a"), "आकाश नीला क्यों है - Podcast (Hindi).m4a");
    }

    #[test]
    fn nothing_is_written_over() {
        let dir = std::env::temp_dir().join(format!("eklavya-test-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        assert_eq!(free(&dir, "a.b.txt"), dir.join("a.b.txt"));
        fs::write(dir.join("a.b.txt"), "").unwrap();
        assert_eq!(free(&dir, "a.b.txt"), dir.join("a.b (2).txt"));
        fs::remove_dir_all(dir).unwrap();
    }
}
