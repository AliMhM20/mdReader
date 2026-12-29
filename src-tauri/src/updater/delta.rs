use flate2::read::GzDecoder;
use flate2::write::GzEncoder;
use flate2::Compression;
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::fs::{self, File};
use std::io::{Cursor, Read, Write};
use std::path::Path;

pub const PATCH_MAGIC: &[u8; 8] = b"MDRPTCH1";
pub const DEFAULT_BLOCK_SIZE: usize = 32 * 1024; // 32 KiB
const OP_COPY: u8 = 0x01;
const OP_INSERT: u8 = 0x02;

#[derive(Debug, Clone)]
pub struct PatchStats {
  pub old_size: u64,
  pub new_size: u64,
  pub patch_size: u64,
  pub patch_sha256: String,
  pub old_sha256: String,
  pub new_sha256: String,
  pub copied_bytes: u64,
  pub inserted_bytes: u64,
}

pub fn sha256_bytes(data: &[u8]) -> String {
  let mut hasher = Sha256::new();
  hasher.update(data);
  hex::encode(hasher.finalize())
}

pub fn sha256_file(path: &Path) -> Result<String, String> {
  let mut file = File::open(path).map_err(|e| format!("Failed to open {}: {}", path.display(), e))?;
  let mut hasher = Sha256::new();
  let mut buf = [0u8; 64 * 1024];
  loop {
    let n = file
      .read(&mut buf)
      .map_err(|e| format!("Failed to read {}: {}", path.display(), e))?;
    if n == 0 {
      break;
    }
    hasher.update(&buf[..n]);
  }
  Ok(hex::encode(hasher.finalize()))
}

/// Create a gzip-compressed binary delta patch (`.mdrpatch`) transforming `old_path` -> `new_path`.
/// Uses fixed-size block indexing with SHA-256 verification and coalesced COPY/INSERT ops.
pub fn create_delta_patch(
  old_path: &Path,
  new_path: &Path,
  out_patch_path: &Path,
  block_size: usize,
) -> Result<PatchStats, String> {
  let old_bytes = fs::read(old_path).map_err(|e| format!("Failed to read old file: {}", e))?;
  let new_bytes = fs::read(new_path).map_err(|e| format!("Failed to read new file: {}", e))?;

  let old_sha = sha256_bytes(&old_bytes);
  let new_sha = sha256_bytes(&new_bytes);
  let bs = block_size.max(256);

  // Index old file blocks by 32-byte SHA-256 digest -> first byte offset
  let mut index: HashMap<[u8; 32], usize> = HashMap::new();
  let mut off = 0usize;
  while off + bs <= old_bytes.len() {
    let mut hasher = Sha256::new();
    hasher.update(&old_bytes[off..off + bs]);
    let digest: [u8; 32] = hasher.finalize().into();
    index.entry(digest).or_insert(off);
    off += bs;
  }

  let mut ops_buf: Vec<u8> = Vec::new();
  let mut pending_insert: Vec<u8> = Vec::new();
  let mut pending_copy: Option<(u64, u64)> = None;
  let mut copied_bytes: u64 = 0;
  let mut inserted_bytes: u64 = 0;

  let flush_insert = |ops: &mut Vec<u8>, ins: &mut Vec<u8>| {
    if !ins.is_empty() {
      ops.push(OP_INSERT);
      ops.extend_from_slice(&(ins.len() as u32).to_le_bytes());
      ops.extend_from_slice(ins);
      ins.clear();
    }
  };

  let flush_copy = |ops: &mut Vec<u8>, cp: &mut Option<(u64, u64)>| {
    if let Some((start, len)) = cp.take() {
      ops.push(OP_COPY);
      ops.extend_from_slice(&start.to_le_bytes());
      ops.extend_from_slice(&(len as u32).to_le_bytes());
    }
  };

  let mut pos = 0usize;
  while pos < new_bytes.len() {
    if pos + bs <= new_bytes.len() {
      let mut hasher = Sha256::new();
      hasher.update(&new_bytes[pos..pos + bs]);
      let digest: [u8; 32] = hasher.finalize().into();

      if let Some(&old_off) = index.get(&digest) {
        if old_bytes[old_off..old_off + bs] == new_bytes[pos..pos + bs] {
          flush_insert(&mut ops_buf, &mut pending_insert);
          match pending_copy {
            Some((start, len)) if start + len == old_off as u64 => {
              pending_copy = Some((start, len + bs as u64));
            }
            _ => {
              flush_copy(&mut ops_buf, &mut pending_copy);
              pending_copy = Some((old_off as u64, bs as u64));
            }
          }
          copied_bytes += bs as u64;
          pos += bs;
          continue;
        }
      }
    }

    flush_copy(&mut ops_buf, &mut pending_copy);
    // Advance by 1 byte only when searching inside large gaps? For speed on multi-MB binaries,
    // step by a small chunk (min(bs, remaining)) when unaligned, keeping delta creation blazingly fast.
    let step = (bs / 8).max(64).min(new_bytes.len() - pos);
    pending_insert.extend_from_slice(&new_bytes[pos..pos + step]);
    inserted_bytes += step as u64;
    pos += step;
  }

  flush_copy(&mut ops_buf, &mut pending_copy);
  flush_insert(&mut ops_buf, &mut pending_insert);

  // Build uncompressed header + ops payload
  let mut payload: Vec<u8> = Vec::with_capacity(8 + 8 + 8 + 32 + 32 + ops_buf.len());
  payload.extend_from_slice(PATCH_MAGIC);
  payload.extend_from_slice(&(old_bytes.len() as u64).to_le_bytes());
  payload.extend_from_slice(&(new_bytes.len() as u64).to_le_bytes());
  payload.extend_from_slice(&hex::decode(&old_sha).unwrap());
  payload.extend_from_slice(&hex::decode(&new_sha).unwrap());
  payload.extend_from_slice(&ops_buf);

  if let Some(parent) = out_patch_path.parent() {
    if !parent.as_os_str().is_empty() {
      fs::create_dir_all(parent).map_err(|e| format!("Failed to create patch dir: {}", e))?;
    }
  }

  let out_file =
    File::create(out_patch_path).map_err(|e| format!("Failed to create patch file: {}", e))?;
  let mut encoder = GzEncoder::new(out_file, Compression::default());
  encoder
    .write_all(&payload)
    .map_err(|e| format!("Failed to write compressed patch: {}", e))?;
  encoder
    .finish()
    .map_err(|e| format!("Failed to finish gzip patch: {}", e))?;

  let patch_size = fs::metadata(out_patch_path)
    .map_err(|e| format!("Failed to stat patch file: {}", e))?
    .len();
  let patch_sha256 = sha256_file(out_patch_path)?;

  Ok(PatchStats {
    old_size: old_bytes.len() as u64,
    new_size: new_bytes.len() as u64,
    patch_size,
    patch_sha256,
    old_sha256: old_sha,
    new_sha256: new_sha,
    copied_bytes,
    inserted_bytes,
  })
}

/// Apply a `.mdrpatch` delta file to `old_path`, writing reconstructed output to `out_new_path`.
/// Verifies BOTH source SHA-256 and final target SHA-256 before succeeding.
pub fn apply_delta_patch(
  old_path: &Path,
  patch_path: &Path,
  out_new_path: &Path,
  expected_patch_sha256: Option<&str>,
) -> Result<String, String> {
  if let Some(expected) = expected_patch_sha256 {
    let actual = sha256_file(patch_path)?;
    if !actual.eq_ignore_ascii_case(expected.trim()) {
      return Err(format!(
        "Patch SHA-256 mismatch: expected {}, got {}",
        expected, actual
      ));
    }
  }

  let patch_file = File::open(patch_path).map_err(|e| format!("Failed to open patch: {}", e))?;
  let mut decoder = GzDecoder::new(patch_file);
  let mut payload = Vec::new();
  decoder
    .read_to_end(&mut payload)
    .map_err(|e| format!("Corrupted gzip patch payload: {}", e))?;

  if payload.len() < 8 + 8 + 8 + 32 + 32 {
    return Err("Truncated patch header".to_string());
  }
  if &payload[..8] != PATCH_MAGIC {
    return Err("Invalid patch magic header".to_string());
  }

  let mut cur = Cursor::new(&payload[8..]);
  let mut u64_buf = [0u8; 8];
  cur.read_exact(&mut u64_buf).map_err(|e| e.to_string())?;
  let expected_old_size = u64::from_le_bytes(u64_buf);
  cur.read_exact(&mut u64_buf).map_err(|e| e.to_string())?;
  let expected_new_size = u64::from_le_bytes(u64_buf);

  let mut old_hash_bytes = [0u8; 32];
  let mut new_hash_bytes = [0u8; 32];
  cur.read_exact(&mut old_hash_bytes).map_err(|e| e.to_string())?;
  cur.read_exact(&mut new_hash_bytes).map_err(|e| e.to_string())?;
  let expected_old_sha = hex::encode(old_hash_bytes);
  let expected_new_sha = hex::encode(new_hash_bytes);

  let old_bytes = fs::read(old_path).map_err(|e| format!("Failed to read source file: {}", e))?;
  if old_bytes.len() as u64 != expected_old_size {
    return Err(format!(
      "Source size mismatch: expected {}, got {}",
      expected_old_size,
      old_bytes.len()
    ));
  }
  let actual_old_sha = sha256_bytes(&old_bytes);
  if actual_old_sha != expected_old_sha {
    return Err(format!(
      "Source SHA-256 mismatch: expected {}, got {}",
      expected_old_sha, actual_old_sha
    ));
  }

  let mut result: Vec<u8> = Vec::with_capacity(expected_new_size as usize);
  let mut op = [0u8; 1];
  let mut u32_buf = [0u8; 4];

  while (cur.position() as usize) < payload.len() - 8 {
    cur.read_exact(&mut op).map_err(|e| e.to_string())?;
    match op[0] {
      OP_COPY => {
        cur.read_exact(&mut u64_buf).map_err(|e| e.to_string())?;
        cur.read_exact(&mut u32_buf).map_err(|e| e.to_string())?;
        let start = u64::from_le_bytes(u64_buf) as usize;
        let len = u32::from_le_bytes(u32_buf) as usize;
        let end = start
          .checked_add(len)
          .ok_or_else(|| "COPY offset overflow".to_string())?;
        if end > old_bytes.len() {
          return Err("COPY range exceeds source file".to_string());
        }
        result.extend_from_slice(&old_bytes[start..end]);
      }
      OP_INSERT => {
        cur.read_exact(&mut u32_buf).map_err(|e| e.to_string())?;
        let len = u32::from_le_bytes(u32_buf) as usize;
        let mut chunk = vec![0u8; len];
        cur
          .read_exact(&mut chunk)
          .map_err(|_| "Truncated INSERT data".to_string())?;
        result.extend_from_slice(&chunk);
      }
      other => return Err(format!("Unknown patch opcode: 0x{:02x}", other)),
    }
  }

  if result.len() as u64 != expected_new_size {
    return Err(format!(
      "Reconstructed size mismatch: expected {}, got {}",
      expected_new_size,
      result.len()
    ));
  }
  let actual_new_sha = sha256_bytes(&result);
  if actual_new_sha != expected_new_sha {
    return Err(format!(
      "Reconstructed SHA-256 mismatch: expected {}, got {}",
      expected_new_sha, actual_new_sha
    ));
  }

  if let Some(parent) = out_new_path.parent() {
    if !parent.as_os_str().is_empty() {
      fs::create_dir_all(parent).map_err(|e| format!("Failed to create output dir: {}", e))?;
    }
  }
  fs::write(out_new_path, &result).map_err(|e| format!("Failed to write patched file: {}", e))?;
  Ok(actual_new_sha)
}

#[cfg(test)]
mod tests {
  use super::*;
  use std::env;

  #[test]
  fn delta_patch_round_trip_matches_byte_for_byte() {
    let dir = env::temp_dir().join("mdreader_delta_test_roundtrip");
    let _ = fs::remove_dir_all(&dir);
    fs::create_dir_all(&dir).unwrap();

    let mut old_data = Vec::new();
    for i in 0..300u32 {
      old_data.extend_from_slice(&format!("block-{:04}-payload-content-repeating-data!!\n", i).repeat(32).into_bytes());
    }
    let mut new_data = old_data.clone();
    // Mutate a small middle slice (simulating app update)
    let start = new_data.len() / 2;
    new_data.splice(start..start + 128, b"UPDATED_VERSION_V2_BINARY_SEGMENT!".iter().copied());
    new_data.extend_from_slice(b"\nTAIL_NEW_SECTION_V2\n");

    let old_path = dir.join("old.bin");
    let new_path = dir.join("new.bin");
    let patch_path = dir.join("update.mdrpatch");
    let out_path = dir.join("patched.bin");
    fs::write(&old_path, &old_data).unwrap();
    fs::write(&new_path, &new_data).unwrap();

    let stats = create_delta_patch(&old_path, &new_path, &patch_path, 4096).unwrap();
    assert!(stats.patch_size < stats.new_size / 2, "expected compact delta patch");

    let applied_sha = apply_delta_patch(&old_path, &patch_path, &out_path, Some(&stats.patch_sha256)).unwrap();
    assert_eq!(applied_sha, stats.new_sha256);
    assert_eq!(fs::read(&out_path).unwrap(), new_data);

    let _ = fs::remove_dir_all(&dir);
  }

  #[test]
  fn delta_patch_rejects_corrupted_file() {
    let dir = env::temp_dir().join("mdreader_delta_test_corrupt");
    let _ = fs::remove_dir_all(&dir);
    fs::create_dir_all(&dir).unwrap();

    let old_path = dir.join("old.bin");
    let new_path = dir.join("new.bin");
    let patch_path = dir.join("update.mdrpatch");
    let out_path = dir.join("patched.bin");
    fs::write(&old_path, vec![1u8; 4096]).unwrap();
    fs::write(&new_path, vec![2u8; 4096]).unwrap();

    let stats = create_delta_patch(&old_path, &new_path, &patch_path, 512).unwrap();
    let mut corrupted = fs::read(&patch_path).unwrap();
    let mid = corrupted.len() / 2;
    corrupted[mid] ^= 0xFF;
    fs::write(&patch_path, corrupted).unwrap();

    let err = apply_delta_patch(&old_path, &patch_path, &out_path, Some(&stats.patch_sha256)).unwrap_err();
    assert!(err.contains("SHA-256 mismatch"), "unexpected error: {}", err);

    let _ = fs::remove_dir_all(&dir);
  }
}
