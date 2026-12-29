use app_lib::updater::delta::{create_delta_patch, sha256_file, DEFAULT_BLOCK_SIZE};
use app_lib::updater::manifest::{DeltaAsset, FullAsset, PlatformManifest, UpdateManifest};
use std::collections::HashMap;
use std::env;
use std::fs;
use std::path::Path;

fn print_usage() {
  eprintln!(
    "Usage:\n  \
     mdreader-delta create <old-file> <new-file> <out.mdrpatch> [--block-size N]\n  \
     mdreader-delta sha256 <file>\n  \
     mdreader-delta manifest --version <v> --repo <owner/repo> --out <update-manifest.json> \
     [--notes <text>] [--win-full <path>] [--win-delta <from:patch:targetBin>] \
     [--linux-full <path>] [--linux-delta <from:patch:targetBin>]"
  );
}

fn main() {
  let args: Vec<String> = env::args().collect();
  if args.len() < 2 {
    print_usage();
    std::process::exit(1);
  }

  match args[1].as_str() {
    "sha256" => {
      if args.len() < 3 {
        print_usage();
        std::process::exit(1);
      }
      let hash = sha256_file(Path::new(&args[2])).expect("sha256 failed");
      println!("{}", hash);
    }
    "create" => {
      if args.len() < 5 {
        print_usage();
        std::process::exit(1);
      }
      let block_size = args
        .iter()
        .position(|a| a == "--block-size")
        .and_then(|i| args.get(i + 1))
        .and_then(|v| v.parse::<usize>().ok())
        .unwrap_or(DEFAULT_BLOCK_SIZE);

      let stats = create_delta_patch(
        Path::new(&args[2]),
        Path::new(&args[3]),
        Path::new(&args[4]),
        block_size,
      )
      .expect("delta patch creation failed");

      let ratio = (stats.patch_size as f64 / stats.new_size.max(1) as f64) * 100.0;
      println!(
        "Patch created: {} bytes ({:.1}% of new {} bytes)\n  patchSha256:  {}\n  targetSha256: {}",
        stats.patch_size, ratio, stats.new_size, stats.patch_sha256, stats.new_sha256
      );
    }
    "manifest" => {
      let get_opt = |flag: &str| -> Option<String> {
        args
          .iter()
          .position(|a| a == flag)
          .and_then(|i| args.get(i + 1).cloned())
      };
      let version = get_opt("--version").expect("missing --version");
      let repo = get_opt("--repo").expect("missing --repo");
      let out = get_opt("--out").expect("missing --out");
      let notes = get_opt("--notes").unwrap_or_default();
      let tag = if version.starts_with('v') {
        version.clone()
      } else {
        format!("v{}", version)
      };
      let base_url = format!(
        "https://github.com/{}/releases/download/{}",
        repo.trim_matches('/'),
        tag
      );

      let mut platforms = HashMap::new();

      let build_delta = |spec: &str| -> DeltaAsset {
        let parts: Vec<&str> = spec.split(':').collect();
        if parts.len() != 3 {
          panic!("invalid delta spec '{}', expected from:patch:targetBin", spec);
        }
        let patch_path = Path::new(parts[1]);
        let target_path = Path::new(parts[2]);
        let file_name = patch_path.file_name().unwrap().to_string_lossy().to_string();
        DeltaAsset {
          from_version: parts[0].to_string(),
          url: format!("{}/{}", base_url, file_name),
          size: fs::metadata(patch_path).expect("stat patch").len(),
          sha256: sha256_file(patch_path).expect("hash patch"),
          target_sha256: sha256_file(target_path).expect("hash target"),
          target_size: fs::metadata(target_path).expect("stat target").len(),
          signature: None,
        }
      };

      if let Some(win_full) = get_opt("--win-full") {
        let p = Path::new(&win_full);
        let file_name = p.file_name().unwrap().to_string_lossy().to_string();
        let deltas = get_opt("--win-delta")
          .map(|s| vec![build_delta(&s)])
          .unwrap_or_default();
        platforms.insert(
          "windows-x86_64".to_string(),
          PlatformManifest {
            full: FullAsset {
              url: format!("{}/{}", base_url, file_name),
              size: fs::metadata(p).expect("stat win full").len(),
              sha256: sha256_file(p).expect("hash win full"),
              file_name,
              kind: "nsis".to_string(),
              signature: None,
            },
            deltas,
          },
        );
      }

      if let Some(linux_full) = get_opt("--linux-full") {
        let p = Path::new(&linux_full);
        let file_name = p.file_name().unwrap().to_string_lossy().to_string();
        let kind = if file_name.ends_with(".AppImage") {
          "appimage"
        } else {
          "deb"
        };
        let deltas = get_opt("--linux-delta")
          .map(|s| vec![build_delta(&s)])
          .unwrap_or_default();
        platforms.insert(
          "linux-x86_64".to_string(),
          PlatformManifest {
            full: FullAsset {
              url: format!("{}/{}", base_url, file_name),
              size: fs::metadata(p).expect("stat linux full").len(),
              sha256: sha256_file(p).expect("hash linux full"),
              file_name,
              kind: kind.to_string(),
              signature: None,
            },
            deltas,
          },
        );
      }

      let manifest = UpdateManifest {
        version: version.trim_start_matches('v').to_string(),
        pub_date: "2026-12-29T00:00:00Z".to_string(),
        notes,
        platforms,
      };
      let json = serde_json::to_string_pretty(&manifest).expect("serialize manifest");
      fs::write(&out, json).expect("write manifest");
      println!("Wrote update manifest to {}", out);
    }
    _ => {
      print_usage();
      std::process::exit(1);
    }
  }
}
