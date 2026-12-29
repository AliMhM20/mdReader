use std::cmp::Ordering;
use std::fmt;

#[derive(Debug, Clone, Eq, PartialEq)]
pub struct SemVer {
  pub major: u64,
  pub minor: u64,
  pub patch: u64,
  pub pre: Vec<String>,
}

impl SemVer {
  pub fn parse(input: &str) -> Result<Self, String> {
    let trimmed = input.trim().trim_start_matches(['v', 'V']);
    if trimmed.is_empty() {
      return Err("Empty version string".to_string());
    }
    let without_build = trimmed.split('+').next().unwrap_or(trimmed);
    let mut parts = without_build.splitn(2, '-');
    let core = parts.next().unwrap_or("");
    let pre_str = parts.next();

    let nums: Vec<&str> = core.split('.').collect();
    if nums.len() != 3 {
      return Err(format!("Invalid SemVer core: {}", input));
    }
    let major = nums[0]
      .parse::<u64>()
      .map_err(|_| format!("Invalid major version in {}", input))?;
    let minor = nums[1]
      .parse::<u64>()
      .map_err(|_| format!("Invalid minor version in {}", input))?;
    let patch = nums[2]
      .parse::<u64>()
      .map_err(|_| format!("Invalid patch version in {}", input))?;

    let pre = match pre_str {
      Some(s) if !s.is_empty() => s.split('.').map(|id| id.to_string()).collect(),
      _ => Vec::new(),
    };

    Ok(Self {
      major,
      minor,
      patch,
      pre,
    })
  }
}

impl Ord for SemVer {
  fn cmp(&self, other: &Self) -> Ordering {
    match (self.major, self.minor, self.patch).cmp(&(other.major, other.minor, other.patch)) {
      Ordering::Equal => match (self.pre.is_empty(), other.pre.is_empty()) {
        (true, true) => Ordering::Equal,
        (true, false) => Ordering::Greater, // 1.0.0 > 1.0.0-beta.1
        (false, true) => Ordering::Less,
        (false, false) => {
          for (a, b) in self.pre.iter().zip(other.pre.iter()) {
            let ord = match (a.parse::<u64>(), b.parse::<u64>()) {
              (Ok(na), Ok(nb)) => na.cmp(&nb),
              (Ok(_), Err(_)) => Ordering::Less,
              (Err(_), Ok(_)) => Ordering::Greater,
              (Err(_), Err(_)) => a.cmp(b),
            };
            if ord != Ordering::Equal {
              return ord;
            }
          }
          self.pre.len().cmp(&other.pre.len())
        }
      },
      non_eq => non_eq,
    }
  }
}

impl PartialOrd for SemVer {
  fn partial_cmp(&self, other: &Self) -> Option<Ordering> {
    Some(self.cmp(other))
  }
}

impl fmt::Display for SemVer {
  fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
    write!(f, "{}.{}.{}", self.major, self.minor, self.patch)?;
    if !self.pre.is_empty() {
      write!(f, "-{}", self.pre.join("."))?;
    }
    Ok(())
  }
}

pub fn is_newer(candidate: &str, current: &str) -> Result<bool, String> {
  Ok(SemVer::parse(candidate)? > SemVer::parse(current)?)
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn semver_ordering_handles_prereleases() {
    assert!(is_newer("0.2.0", "0.1.9").unwrap());
    assert!(is_newer("v1.0.0", "1.0.0-beta.1").unwrap());
    assert!(is_newer("1.6.2", "1.6.2-beta.1").unwrap());
    assert!(is_newer("1.6.2-beta.10", "1.6.2-beta.2").unwrap());
    assert!(!is_newer("0.2.0", "0.2.0").unwrap());
    assert!(!is_newer("0.1.0", "0.2.0").unwrap());
  }
}
