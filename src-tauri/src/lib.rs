pub mod updater;

use serde::Serialize;
use std::path::Path;
use tauri::{Emitter, Manager};

#[derive(Serialize, Clone)]
struct OpenedFile {
  name: String,
  path: String,
  content: String,
}

fn clean_windows_path(path: &Path) -> String {
  let s = path.to_string_lossy().to_string();
  if let Some(stripped) = s.strip_prefix(r"\\?\") {
    stripped.to_string()
  } else {
    s
  }
}

fn read_file_internal(path_str: &str) -> Result<OpenedFile, String> {
  let raw_path = Path::new(path_str);
  if !raw_path.is_file() {
    return Err(format!("فایل یافت نشد: {}", path_str));
  }
  let canonical = std::fs::canonicalize(raw_path).unwrap_or_else(|_| raw_path.to_path_buf());
  let clean_path = clean_windows_path(&canonical);
  let bytes = std::fs::read(&canonical).map_err(|e| format!("خطا در خواندن فایل: {}", e))?;
  let content = String::from_utf8(bytes)
    .or_else(|e| Ok::<String, std::string::FromUtf8Error>(String::from_utf8_lossy(e.as_bytes()).into_owned()))
    .map_err(|e| format!("خطا در رمزگشایی فایل: {}", e))?;
  let name = Path::new(&clean_path)
    .file_name()
    .and_then(|n| n.to_str())
    .unwrap_or("document.md")
    .to_string();

  Ok(OpenedFile {
    name,
    path: clean_path,
    content,
  })
}

fn find_file_in_args<I, S>(args: I) -> Option<OpenedFile>
where
  I: IntoIterator<Item = S>,
  S: AsRef<str>,
{
  for arg in args.into_iter().skip(1) {
    let val = arg.as_ref().trim();
    if val.is_empty() || val.starts_with('-') {
      continue;
    }
    let p = Path::new(val);
    if p.is_file() {
      if let Ok(opened) = read_file_internal(val) {
        return Some(opened);
      }
    }
  }
  None
}

#[tauri::command]
fn get_opened_file() -> Option<OpenedFile> {
  let args: Vec<String> = std::env::args().collect();
  find_file_in_args(&args)
}

#[tauri::command]
fn read_file_path(path: String) -> Result<OpenedFile, String> {
  read_file_internal(&path)
}

#[tauri::command]
fn write_file_path(path: String, content: String) -> Result<String, String> {
  let target = Path::new(&path);
  if let Some(parent) = target.parent() {
    if !parent.as_os_str().is_empty() && !parent.exists() {
      std::fs::create_dir_all(parent)
        .map_err(|e| format!("خطا در ایجاد پوشه مقصد: {}", e))?;
    }
  }
  std::fs::write(target, content.as_bytes())
    .map_err(|e| format!("خطا در ذخیره فایل: {}", e))?;
  let canonical = std::fs::canonicalize(target).unwrap_or_else(|_| target.to_path_buf());
  Ok(clean_windows_path(&canonical))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .plugin(tauri_plugin_dialog::init())
    .plugin(tauri_plugin_single_instance::init(|app, args, _cwd| {
      if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
      }
      if let Some(file) = find_file_in_args(&args) {
        let _ = app.emit("open-file-from-os", file);
      }
    }))
    .invoke_handler(tauri::generate_handler![
      get_opened_file,
      read_file_path,
      write_file_path,
      updater::get_app_version,
      updater::get_updater_logs,
      updater::check_for_updates,
      updater::download_and_prepare_update,
      updater::apply_update_and_restart
    ])
    .setup(|app| {
      if cfg!(debug_assertions) {
        app.handle().plugin(
          tauri_plugin_log::Builder::default()
            .level(log::LevelFilter::Info)
            .build(),
        )?;
      }
      Ok(())
    })
    .run(tauri::generate_context!())
    .expect("error while building tauri application");
}
