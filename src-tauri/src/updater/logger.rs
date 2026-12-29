use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::PathBuf;
use std::time::{SystemTime, UNIX_EPOCH};

pub fn updater_log_path() -> PathBuf {
  let base = dirs::data_local_dir().unwrap_or_else(std::env::temp_dir);
  base.join("mdReader").join("logs").join("updater.log")
}

pub fn log_line(message: &str) {
  let path = updater_log_path();
  if let Some(parent) = path.parent() {
    let _ = fs::create_dir_all(parent);
  }
  let ts = SystemTime::now()
    .duration_since(UNIX_EPOCH)
    .map(|d| d.as_secs())
    .unwrap_or(0);
  if let Ok(mut file) = OpenOptions::new().create(true).append(true).open(&path) {
    let _ = writeln!(file, "[{}] {}", ts, message);
  }
}

pub fn read_recent_logs(max_lines: usize) -> Vec<String> {
  let path = updater_log_path();
  let Ok(content) = fs::read_to_string(&path) else {
    return Vec::new();
  };
  let lines: Vec<String> = content.lines().map(|l| l.to_string()).collect();
  if lines.len() <= max_lines {
    lines
  } else {
    lines[lines.len() - max_lines..].to_vec()
  }
}
