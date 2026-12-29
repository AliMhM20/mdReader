pub mod apply;
pub mod delta;
pub mod logger;
pub mod manifest;
pub mod semver;

use apply::spawn_detached_helper;
use delta::{apply_delta_patch, sha256_file};
use logger::{log_line, read_recent_logs};
use manifest::{current_platform_key, select_best_update, SelectedUpdate, UpdateManifest};
use reqwest::header::{RANGE, USER_AGENT};
use semver::is_newer;
use serde::{Deserialize, Serialize};
use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::PathBuf;
use std::process::Command;
use std::time::Instant;
use tauri::{AppHandle, Emitter};

const DEFAULT_MANIFEST_URL: &str =
  "https://github.com/AliMhM20/mdReader/releases/latest/download/update-manifest.json";

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateCheckResult {
  pub current_version: String,
  pub latest_version: Option<String>,
  pub update_available: bool,
  pub notes: String,
  pub selected: Option<SelectedUpdate>,
  pub error: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateProgressEvent {
  pub stage: String, // "downloading" | "verifying" | "patching" | "ready" | "error"
  pub mode: String,  // "delta" | "full"
  pub downloaded: u64,
  pub total: u64,
  pub percent: f64,
  pub speed_bps: u64,
  pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PreparedUpdate {
  pub mode: String,
  pub version: String,
  pub staged_path: String,
  pub target_sha256: String,
  pub kind: String,
}

fn staging_dir(version: &str) -> PathBuf {
  std::env::temp_dir().join(format!("mdreader-update-staging-{}", version))
}

async fn download_with_resume(
  app: &AppHandle,
  url: &str,
  dest: &PathBuf,
  total_hint: u64,
  mode: &str,
) -> Result<(), String> {
  if let Some(parent) = dest.parent() {
    fs::create_dir_all(parent).map_err(|e| format!("Failed to create staging dir: {}", e))?;
  }

  let part_path = PathBuf::from(format!("{}.part", dest.display()));
  let existing_len = fs::metadata(&part_path).map(|m| m.len()).unwrap_or(0);

  let client = reqwest::Client::builder()
    .timeout(std::time::Duration::from_secs(300))
    .build()
    .map_err(|e| format!("HTTP client error: {}", e))?;

  let mut req = client.get(url).header(USER_AGENT, "mdReader-Updater/1.0");
  if existing_len > 0 {
    log_line(&format!("Resuming download from byte {}", existing_len));
    req = req.header(RANGE, format!("bytes={}-", existing_len));
  }

  let mut resp = req
    .send()
    .await
    .map_err(|e| format!("خطا در اتصال به سرور دانلود: {}", e))?;

  let resumed = existing_len > 0 && resp.status() == reqwest::StatusCode::PARTIAL_CONTENT;
  if !resp.status().is_success() {
    return Err(format!("سرور دانلود کد خطای {} برگرداند.", resp.status()));
  }

  let content_len = resp.content_length().unwrap_or(0);
  let total = if resumed {
    existing_len + content_len
  } else if content_len > 0 {
    content_len
  } else {
    total_hint
  };

  let mut file = if resumed {
    OpenOptions::new()
      .append(true)
      .open(&part_path)
      .map_err(|e| format!("Failed to open .part file: {}", e))?
  } else {
    OpenOptions::new()
      .create(true)
      .write(true)
      .truncate(true)
      .open(&part_path)
      .map_err(|e| format!("Failed to create .part file: {}", e))?
  };

  let mut downloaded = if resumed { existing_len } else { 0 };
  let start = Instant::now();
  let mut last_emit = Instant::now();

  while let Some(chunk) = resp
    .chunk()
    .await
    .map_err(|e| format!("قطع اتصال هنگام دانلود: {}", e))?
  {
    file
      .write_all(&chunk)
      .map_err(|e| format!("خطا در نوشتن فایل دانلود: {}", e))?;
    downloaded += chunk.len() as u64;

    if last_emit.elapsed().as_millis() >= 120 || (total > 0 && downloaded >= total) {
      let elapsed = start.elapsed().as_secs_f64().max(0.05);
      let session_bytes = downloaded.saturating_sub(if resumed { existing_len } else { 0 });
      let speed_bps = (session_bytes as f64 / elapsed) as u64;
      let percent = if total > 0 {
        ((downloaded as f64 / total as f64) * 100.0).min(100.0)
      } else {
        0.0
      };
      let _ = app.emit(
        "update-progress",
        UpdateProgressEvent {
          stage: "downloading".into(),
          mode: mode.into(),
          downloaded,
          total,
          percent,
          speed_bps,
          message: if resumed {
            "در حال ادامه دانلود..."
          } else {
            "در حال دانلود آپدیت..."
          }
          .into(),
        },
      );
      last_emit = Instant::now();
    }
  }

  file.flush().map_err(|e| e.to_string())?;
  drop(file);
  let _ = fs::remove_file(dest);
  fs::rename(&part_path, dest).map_err(|e| format!("Failed to finalize download: {}", e))?;
  Ok(())
}

#[tauri::command]
pub fn get_app_version() -> String {
  env!("CARGO_PKG_VERSION").to_string()
}

#[tauri::command]
pub fn get_updater_logs() -> Vec<String> {
  read_recent_logs(100)
}

#[tauri::command]
pub async fn check_for_updates(manifest_url: Option<String>) -> UpdateCheckResult {
  let current = get_app_version();
  let url = manifest_url
    .filter(|s| !s.trim().is_empty())
    .unwrap_or_else(|| DEFAULT_MANIFEST_URL.to_string());

  log_line(&format!("Checking updates for v{} at {}", current, url));

  let client = match reqwest::Client::builder()
    .timeout(std::time::Duration::from_secs(15))
    .build()
  {
    Ok(c) => c,
    Err(e) => {
      return UpdateCheckResult {
        current_version: current,
        latest_version: None,
        update_available: false,
        notes: String::new(),
        selected: None,
        error: Some(e.to_string()),
      }
    }
  };

  let resp = match client.get(&url).header(USER_AGENT, "mdReader-Updater/1.0").send().await {
    Ok(r) => r,
    Err(e) => {
      log_line(&format!("Update check failed: {}", e));
      return UpdateCheckResult {
        current_version: current,
        latest_version: None,
        update_available: false,
        notes: String::new(),
        selected: None,
        error: Some(format!("امکان بررسی نسخه جدید وجود ندارد: {}", e)),
      };
    }
  };

  if !resp.status().is_success() {
    let msg = format!("سرور آپدیت کد {} برگرداند.", resp.status());
    log_line(&msg);
    return UpdateCheckResult {
      current_version: current,
      latest_version: None,
      update_available: false,
      notes: String::new(),
      selected: None,
      error: Some(msg),
    };
  }

  let body_text = match resp.text().await {
    Ok(t) => t,
    Err(e) => {
      let msg = format!("خطا در دریافت manifest آپدیت: {}", e);
      log_line(&msg);
      return UpdateCheckResult {
        current_version: current,
        latest_version: None,
        update_available: false,
        notes: String::new(),
        selected: None,
        error: Some(msg),
      };
    }
  };
  let manifest: UpdateManifest = match serde_json::from_str(&body_text) {
    Ok(m) => m,
    Err(e) => {
      let msg = format!("فرمت manifest آپدیت نامعتبر است: {}", e);
      log_line(&msg);
      return UpdateCheckResult {
        current_version: current,
        latest_version: None,
        update_available: false,
        notes: String::new(),
        selected: None,
        error: Some(msg),
      };
    }
  };

  let newer = is_newer(&manifest.version, &current).unwrap_or(false);
  if !newer {
    log_line(&format!("Already up to date (current={}, remote={})", current, manifest.version));
    return UpdateCheckResult {
      current_version: current,
      latest_version: Some(manifest.version),
      update_available: false,
      notes: manifest.notes,
      selected: None,
      error: None,
    };
  }

  let platform_key = current_platform_key();
  let Some(platform) = manifest.platforms.get(platform_key) else {
    return UpdateCheckResult {
      current_version: current,
      latest_version: Some(manifest.version),
      update_available: false,
      notes: manifest.notes,
      selected: None,
      error: Some(format!("بسته آپدیت برای پلتفرم {} موجود نیست.", platform_key)),
    };
  };

  let selected = select_best_update(platform, &current);
  log_line(&format!(
    "Update available: v{} -> v{} (mode={:?})",
    current, manifest.version, selected
  ));

  UpdateCheckResult {
    current_version: current,
    latest_version: Some(manifest.version),
    update_available: true,
    notes: manifest.notes,
    selected: Some(selected),
    error: None,
  }
}

#[tauri::command]
pub async fn download_and_prepare_update(
  app: AppHandle,
  latest_version: String,
  selected: SelectedUpdate,
) -> Result<PreparedUpdate, String> {
  let stage = staging_dir(&latest_version);
  fs::create_dir_all(&stage).map_err(|e| e.to_string())?;

  match selected {
    SelectedUpdate::Delta {
      url,
      size,
      sha256,
      target_sha256,
      ..
    } => {
      let patch_path = stage.join("update.mdrpatch");
      let patched_bin = stage.join(if cfg!(windows) { "app.exe" } else { "mdReader.new" });
      log_line(&format!("Downloading delta patch from {}", url));
      download_with_resume(&app, &url, &patch_path, size, "delta").await?;

      let _ = app.emit(
        "update-progress",
        UpdateProgressEvent {
          stage: "patching".into(),
          mode: "delta".into(),
          downloaded: size,
          total: size,
          percent: 100.0,
          speed_bps: 0,
          message: "در حال اعتبارسنجی و اعمال پچ تفاضلی...".into(),
        },
      );

      let current_target = resolve_target_binary()?;
      let applied_sha = apply_delta_patch(&current_target, &patch_path, &patched_bin, Some(&sha256))?;
      if !applied_sha.eq_ignore_ascii_case(target_sha256.trim()) {
        return Err("هش نهایی فایل پس از اعمال پچ تفاضلی مطابقت ندارد.".into());
      }
      log_line("Delta patch applied and verified in staging directory.");

      let _ = app.emit(
        "update-progress",
        UpdateProgressEvent {
          stage: "ready".into(),
          mode: "delta".into(),
          downloaded: size,
          total: size,
          percent: 100.0,
          speed_bps: 0,
          message: "آپدیت آماده نصب و راه‌اندازی مجدد است.".into(),
        },
      );

      Ok(PreparedUpdate {
        mode: "delta".into(),
        version: latest_version,
        staged_path: patched_bin.to_string_lossy().to_string(),
        target_sha256,
        kind: "binary".into(),
      })
    }
    SelectedUpdate::Full {
      url,
      size,
      sha256,
      file_name,
      kind,
      ..
    } => {
      let dest = stage.join(&file_name);
      log_line(&format!("Downloading full package from {}", url));
      download_with_resume(&app, &url, &dest, size, "full").await?;

      let _ = app.emit(
        "update-progress",
        UpdateProgressEvent {
          stage: "verifying".into(),
          mode: "full".into(),
          downloaded: size,
          total: size,
          percent: 100.0,
          speed_bps: 0,
          message: "در حال بررسی یکپارچگی SHA-256...".into(),
        },
      );

      let actual_sha = sha256_file(&dest)?;
      if !sha256.is_empty() && !actual_sha.eq_ignore_ascii_case(sha256.trim()) {
        let msg = format!(
          "هش فایل دانلودشده مطابقت ندارد (expected {}, got {})",
          sha256, actual_sha
        );
        log_line(&msg);
        let _ = fs::remove_file(&dest);
        return Err(msg);
      }

      let _ = app.emit(
        "update-progress",
        UpdateProgressEvent {
          stage: "ready".into(),
          mode: "full".into(),
          downloaded: size,
          total: size,
          percent: 100.0,
          speed_bps: 0,
          message: "پکیج کامل تأیید شد و آماده نصب است.".into(),
        },
      );

      Ok(PreparedUpdate {
        mode: "full".into(),
        version: latest_version,
        staged_path: dest.to_string_lossy().to_string(),
        target_sha256: actual_sha,
        kind,
      })
    }
  }
}

fn resolve_target_binary() -> Result<PathBuf, String> {
  #[cfg(target_os = "linux")]
  {
    if let Ok(appimage) = std::env::var("APPIMAGE") {
      if !appimage.is_empty() {
        return Ok(PathBuf::from(appimage));
      }
    }
  }
  std::env::current_exe().map_err(|e| format!("Failed to locate current executable: {}", e))
}

#[tauri::command]
pub fn apply_update_and_restart(app: AppHandle, prepared: PreparedUpdate) -> Result<(), String> {
  let staged = PathBuf::from(&prepared.staged_path);
  if !staged.exists() {
    return Err("فایل آماده آپدیت یافت نشد.".into());
  }

  if prepared.mode == "delta" || prepared.kind == "appimage" {
    let target = resolve_target_binary()?;
    spawn_detached_helper(&staged, &target, &prepared.target_sha256)?;
    app.exit(0);
    return Ok(());
  }

  // Full installer handoff
  #[cfg(windows)]
  {
    log_line(&format!("Launching Windows installer: {}", staged.display()));
    Command::new(&staged)
      .spawn()
      .map_err(|e| format!("خطا در اجرای فایل نصبی: {}", e))?;
    app.exit(0);
    return Ok(());
  }

  #[cfg(target_os = "linux")]
  {
    log_line(&format!("Opening Linux package: {}", staged.display()));
    let _ = Command::new("xdg-open").arg(&staged).spawn();
    return Ok(());
  }

  #[allow(unreachable_code)]
  Ok(())
}
