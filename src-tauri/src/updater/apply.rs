use crate::updater::delta::sha256_file;
use crate::updater::logger::log_line;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::thread;
use std::time::Duration;

/// Atomically swap `staged_path` into `target_path` with backup and automatic rollback on failure.
pub fn atomic_replace_with_rollback(
  staged_path: &Path,
  target_path: &Path,
  expected_sha256: &str,
) -> Result<(), String> {
  log_line(&format!(
    "Verifying staged file {} before swap",
    staged_path.display()
  ));
  let staged_hash = sha256_file(staged_path)?;
  if !staged_hash.eq_ignore_ascii_case(expected_sha256.trim()) {
    let msg = format!(
      "Staged SHA-256 mismatch: expected {}, got {}",
      expected_sha256, staged_hash
    );
    log_line(&msg);
    return Err(msg);
  }

  let backup_path = PathBuf::from(format!("{}.bak", target_path.display()));
  if backup_path.exists() {
    let _ = fs::remove_file(&backup_path);
  }

  // Backup existing target
  if target_path.exists() {
    log_line(&format!(
      "Creating backup {} -> {}",
      target_path.display(),
      backup_path.display()
    ));
    fs::rename(target_path, &backup_path).map_err(|e| {
      let msg = format!("Failed to create backup (may need UAC/admin): {}", e);
      log_line(&msg);
      msg
    })?;
  }

  // Move staged into target (fallback to copy if across filesystems)
  let move_res = fs::rename(staged_path, target_path).or_else(|_| {
    fs::copy(staged_path, target_path).map(|_| {
      let _ = fs::remove_file(staged_path);
    })
  });

  if let Err(e) = move_res {
    log_line(&format!("Swap failed ({}), rolling back!", e));
    if backup_path.exists() {
      let _ = fs::rename(&backup_path, target_path);
    }
    return Err(format!("Swap failed and rolled back: {}", e));
  }

  // Verify installed target hash
  let installed_hash = sha256_file(target_path);
  match installed_hash {
    Ok(h) if h.eq_ignore_ascii_case(expected_sha256.trim()) => {
      #[cfg(unix)]
      {
        use std::os::unix::fs::PermissionsExt;
        if let Ok(meta) = fs::metadata(target_path) {
          let mut perms = meta.permissions();
          perms.set_mode(0o755);
          let _ = fs::set_permissions(target_path, perms);
        }
      }
      log_line("Atomic update verified successfully; removing backup.");
      let _ = fs::remove_file(&backup_path);
      Ok(())
    }
    other => {
      log_line(&format!(
        "Post-swap hash verification failed ({:?}), executing automatic rollback!",
        other
      ));
      let _ = fs::remove_file(target_path);
      if backup_path.exists() {
        let _ = fs::rename(&backup_path, target_path);
      }
      Err("Post-swap verification failed; rolled back to previous version.".to_string())
    }
  }
}

/// Detached helper entry point invoked via `--apply-update --pid <pid> --source <path> --target <path> --sha256 <hex>`.
/// Returns `true` if the current process ran as the update helper and should exit without launching the UI.
pub fn maybe_run_apply_helper() -> bool {
  let args: Vec<String> = std::env::args().collect();
  if !args.iter().any(|a| a == "--apply-update") {
    return false;
  }

  let get_arg = |flag: &str| -> Option<String> {
    args
      .iter()
      .position(|a| a == flag)
      .and_then(|i| args.get(i + 1).cloned())
  };

  let Some(source) = get_arg("--source") else {
    log_line("Helper missing --source");
    return true;
  };
  let Some(target) = get_arg("--target") else {
    log_line("Helper missing --target");
    return true;
  };
  let Some(expected_sha) = get_arg("--sha256") else {
    log_line("Helper missing --sha256");
    return true;
  };
  let parent_pid = get_arg("--pid").and_then(|p| p.parse::<u32>().ok());

  log_line(&format!(
    "Helper started: pid={:?} source={} target={}",
    parent_pid, source, target
  ));

  // Give the parent process a brief moment to release locks on Windows (.exe/.dll)
  wait_for_parent_exit(parent_pid);

  let target_path = Path::new(&target);
  let res = atomic_replace_with_rollback(Path::new(&source), target_path, &expected_sha);
  if let Err(err) = res {
    log_line(&format!("Helper apply failed: {}", err));
  }

  // Relaunch target (original version if rolled back, new version if succeeded)
  log_line(&format!("Relaunching {}", target_path.display()));
  let _ = Command::new(target_path).spawn();
  true
}

fn wait_for_parent_exit(pid: Option<u32>) {
  let Some(pid) = pid else {
    thread::sleep(Duration::from_millis(800));
    return;
  };
  for _ in 0..40 {
    #[cfg(windows)]
    {
      let out = Command::new("tasklist")
        .args(["/FI", &format!("PID eq {}", pid), "/NH"])
        .output();
      if let Ok(o) = out {
        let s = String::from_utf8_lossy(&o.stdout);
        if !s.contains(&pid.to_string()) {
          thread::sleep(Duration::from_millis(250));
          return;
        }
      }
    }
    #[cfg(unix)]
    {
      let proc_path = format!("/proc/{}", pid);
      if !Path::new(&proc_path).exists() {
        thread::sleep(Duration::from_millis(250));
        return;
      }
    }
    thread::sleep(Duration::from_millis(500));
  }
}

pub fn spawn_detached_helper(staged_path: &Path, target_path: &Path, expected_sha256: &str) -> Result<(), String> {
  let current_exe =
    std::env::current_exe().map_err(|e| format!("Failed to locate current exe: {}", e))?;
  let helper_name = if cfg!(windows) {
    "mdreader-updater-helper.exe"
  } else {
    "mdreader-updater-helper"
  };
  let helper_path = std::env::temp_dir().join(helper_name);
  fs::copy(&current_exe, &helper_path)
    .map_err(|e| format!("Failed to copy helper binary: {}", e))?;

  let pid = std::process::id();
  log_line(&format!(
    "Spawning helper {} for pid={}",
    helper_path.display(),
    pid
  ));

  Command::new(&helper_path)
    .args([
      "--apply-update",
      "--pid",
      &pid.to_string(),
      "--source",
      &staged_path.to_string_lossy(),
      "--target",
      &target_path.to_string_lossy(),
      "--sha256",
      expected_sha256,
    ])
    .spawn()
    .map_err(|e| format!("Failed to launch update helper: {}", e))?;

  Ok(())
}

#[cfg(test)]
mod tests {
  use super::*;
  use crate::updater::delta::sha256_bytes;
  use std::env;

  #[test]
  fn atomic_replace_succeeds_and_removes_backup() {
    let dir = env::temp_dir().join("mdreader_atomic_ok");
    let _ = fs::remove_dir_all(&dir);
    fs::create_dir_all(&dir).unwrap();

    let target = dir.join("app.bin");
    let staged = dir.join("app.new");
    fs::write(&target, b"OLD_BINARY").unwrap();
    fs::write(&staged, b"NEW_BINARY").unwrap();
    let new_hash = sha256_bytes(b"NEW_BINARY");

    atomic_replace_with_rollback(&staged, &target, &new_hash).unwrap();
    assert_eq!(fs::read(&target).unwrap(), b"NEW_BINARY");
    assert!(!PathBuf::from(format!("{}.bak", target.display())).exists());

    let _ = fs::remove_dir_all(&dir);
  }

  #[test]
  fn atomic_replace_rejects_bad_hash_without_touching_target() {
    let dir = env::temp_dir().join("mdreader_atomic_bad_hash");
    let _ = fs::remove_dir_all(&dir);
    fs::create_dir_all(&dir).unwrap();

    let target = dir.join("app.bin");
    let staged = dir.join("app.new");
    fs::write(&target, b"ORIGINAL_SAFE_BINARY").unwrap();
    fs::write(&staged, b"CORRUPTED_BINARY").unwrap();

    let err = atomic_replace_with_rollback(&staged, &target, "deadbeef").unwrap_err();
    assert!(err.contains("mismatch"));
    assert_eq!(fs::read(&target).unwrap(), b"ORIGINAL_SAFE_BINARY");

    let _ = fs::remove_dir_all(&dir);
  }
}
