use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Maximum ratio of delta size to full installer size before falling back to full download (70%).
pub const DELTA_MAX_RATIO: f64 = 0.70;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FullAsset {
  pub url: String,
  pub size: u64,
  pub sha256: String,
  pub file_name: String,
  pub kind: String, // "nsis" | "msi" | "appimage" | "deb"
  #[serde(default)]
  pub signature: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeltaAsset {
  pub from_version: String,
  pub url: String,
  pub size: u64,
  pub sha256: String,
  pub target_sha256: String,
  pub target_size: u64,
  #[serde(default)]
  pub signature: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PlatformManifest {
  pub full: FullAsset,
  #[serde(default)]
  pub deltas: Vec<DeltaAsset>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateManifest {
  pub version: String,
  #[serde(default)]
  pub pub_date: String,
  #[serde(default)]
  pub notes: String,
  pub platforms: HashMap<String, PlatformManifest>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "mode", rename_all = "camelCase")]
pub enum SelectedUpdate {
  Delta {
    url: String,
    size: u64,
    sha256: String,
    target_sha256: String,
    target_size: u64,
    full_size: u64,
    savings_percent: u8,
  },
  Full {
    url: String,
    size: u64,
    sha256: String,
    file_name: String,
    kind: String,
    reason: String,
  },
}

pub fn current_platform_key() -> &'static str {
  #[cfg(all(target_os = "windows", target_arch = "x86_64"))]
  {
    "windows-x86_64"
  }
  #[cfg(all(target_os = "linux", target_arch = "x86_64"))]
  {
    "linux-x86_64"
  }
  #[cfg(all(target_os = "macos", target_arch = "aarch64"))]
  {
    "macos-aarch64"
  }
  #[cfg(not(any(
    all(target_os = "windows", target_arch = "x86_64"),
    all(target_os = "linux", target_arch = "x86_64"),
    all(target_os = "macos", target_arch = "aarch64")
  )))]
  {
    "unknown"
  }
}

/// Choose Delta patch when available for `current_version` AND smaller than 70% of the full package.
/// Otherwise gracefully falls back to the full installer.
pub fn select_best_update(platform: &PlatformManifest, current_version: &str) -> SelectedUpdate {
  let normalized_current = current_version.trim().trim_start_matches(['v', 'V']);
  let full = &platform.full;

  if let Some(delta) = platform
    .deltas
    .iter()
    .find(|d| d.from_version.trim().trim_start_matches(['v', 'V']) == normalized_current)
  {
    let max_allowed = (full.size as f64 * DELTA_MAX_RATIO) as u64;
    if full.size == 0 || delta.size < max_allowed {
      let savings = if full.size > 0 && delta.size < full.size {
        (((full.size - delta.size) as f64 / full.size as f64) * 100.0).round() as u8
      } else {
        0
      };
      return SelectedUpdate::Delta {
        url: delta.url.clone(),
        size: delta.size,
        sha256: delta.sha256.clone(),
        target_sha256: delta.target_sha256.clone(),
        target_size: delta.target_size,
        full_size: full.size,
        savings_percent: savings,
      };
    }

    return SelectedUpdate::Full {
      url: full.url.clone(),
      size: full.size,
      sha256: full.sha256.clone(),
      file_name: full.file_name.clone(),
      kind: full.kind.clone(),
      reason: "حجم پچ تفاضلی بیش از ۷۰٪ پکیج کامل است؛ نسخه کامل انتخاب شد.".to_string(),
    };
  }

  SelectedUpdate::Full {
    url: full.url.clone(),
    size: full.size,
    sha256: full.sha256.clone(),
    file_name: full.file_name.clone(),
    kind: full.kind.clone(),
    reason: "پچ تفاضلی برای نسخه فعلی موجود نیست؛ نسخه کامل انتخاب شد.".to_string(),
  }
}

#[cfg(test)]
mod tests {
  use super::*;

  fn sample_platform(delta_size: u64, from_ver: &str) -> PlatformManifest {
    PlatformManifest {
      full: FullAsset {
        url: "https://example.com/setup.exe".into(),
        size: 1000,
        sha256: "fullhash".into(),
        file_name: "setup.exe".into(),
        kind: "nsis".into(),
        signature: None,
      },
      deltas: vec![DeltaAsset {
        from_version: from_ver.into(),
        url: "https://example.com/delta.mdrpatch".into(),
        size: delta_size,
        sha256: "deltahash".into(),
        target_sha256: "targethash".into(),
        target_size: 2000,
        signature: None,
      }],
    }
  }

  #[test]
  fn selects_delta_when_under_70_percent() {
    match select_best_update(&sample_platform(300, "0.1.0"), "0.1.0") {
      SelectedUpdate::Delta { savings_percent, .. } => assert_eq!(savings_percent, 70),
      SelectedUpdate::Full { .. } => panic!("expected delta"),
    }
  }

  #[test]
  fn falls_back_to_full_when_delta_too_large_or_missing() {
    assert!(matches!(
      select_best_update(&sample_platform(750, "0.1.0"), "0.1.0"),
      SelectedUpdate::Full { .. }
    ));
    assert!(matches!(
      select_best_update(&sample_platform(100, "0.1.0"), "0.0.5"),
      SelectedUpdate::Full { .. }
    ));
  }
}
