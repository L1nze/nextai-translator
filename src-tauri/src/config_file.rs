//! """安全迁移和原子更新配置，出错时保留原始数据。"""
use serde_json::{Map, Value};
use std::{
    fs,
    io::{self, Write},
    path::Path,
};
use tempfile::{Builder, NamedTempFile};

/// Move the legacy directory or publish a complete copy.
pub fn prepare(old: &Path, dest: &Path) -> io::Result<()> {
    if dest.try_exists()? {
        return Ok(());
    }
    if !old.try_exists()? {
        return fs::create_dir_all(dest);
    }
    if fs::rename(old, dest).is_ok() {
        return Ok(());
    }
    copy_legacy(old, dest)
}

/// Leave the original untouched when rename is unavailable.
fn copy_legacy(old: &Path, dest: &Path) -> io::Result<()> {
    let staging = tempfile::tempdir_in(dest.parent().ok_or(io::ErrorKind::InvalidInput)?)?;
    copy_tree(old, staging.path())?;
    fs::rename(staging.path(), dest)
}

/// Copy regular files and folders without following links.
fn copy_tree(from: &Path, to: &Path) -> io::Result<()> {
    for entry in fs::read_dir(from)? {
        let entry = entry?;
        let target = to.join(entry.file_name());
        let kind = entry.file_type()?;
        if kind.is_dir() {
            fs::create_dir(&target)?;
            copy_tree(&entry.path(), &target)?;
        } else if kind.is_file() {
            fs::copy(entry.path(), target)?;
        } else {
            return Err(io::ErrorKind::Unsupported.into());
        }
    }
    Ok(())
}

/// Publish a fully written file on the same volume.
pub fn replace(dir: &Path, data: &[u8]) -> io::Result<()> {
    let mut tmp = NamedTempFile::new_in(dir)?;
    tmp.write_all(data)?;
    tmp.as_file().sync_all()?;
    tmp.persist(dir.join("config.json"))?;
    Ok(())
}

/// Preserve unreadable settings before resetting to defaults.
pub fn read(dir: &Path) -> io::Result<String> {
    let path = dir.join("config.json");
    let bytes = match fs::read(&path) {
        Ok(bytes) => bytes,
        Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok("{}".into()),
        Err(e) => return Err(e),
    };
    if let Ok(text) = std::str::from_utf8(&bytes) {
        if serde_json::from_str::<Map<String, Value>>(text).is_ok() {
            return Ok(text.to_owned());
        }
    }
    let mut backup = Builder::new()
        .prefix("config.json.corrupted-")
        .tempfile_in(dir)?;
    backup.write_all(&bytes)?;
    backup.as_file().sync_all()?;
    backup.keep()?;
    replace(dir, b"{}")?;
    Ok("{}".into())
}

/// Merge partial updates while retaining unknown fields.
pub fn merged(dir: &Path, changes: &str) -> io::Result<(Vec<u8>, bool)> {
    let patch: Map<String, Value> = serde_json::from_str(changes)?;
    let mut config: Map<String, Value> = serde_json::from_str(&read(dir)?)?;
    let rebind = patch.iter().any(|(key, value)| {
        (key == "hotkey" || key.ends_with("Hotkey")) && config.get(key) != Some(value)
    });
    config.extend(patch);
    Ok((serde_json::to_vec(&config)?, rebind))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    /// Copy failure must preserve the original settings.
    #[test]
    fn failed_copy_keeps_original() {
        let root = tempfile::tempdir().unwrap();
        let old = root.path().join("old");
        let dest = root.path().join("new");
        fs::create_dir(&old).unwrap();
        fs::write(old.join("config.json"), "{}").unwrap();
        fs::create_dir_all(dest.join("config.json")).unwrap();
        let result = copy_legacy(&old, &dest);
        assert!(old.join("config.json").is_file());
        assert!(result.is_err());
    }

    /// A fallback copy must include subdirectories.
    #[test]
    fn fallback_preserves_nested_files() {
        let root = tempfile::tempdir().unwrap();
        let old = root.path().join("old");
        let dest = root.path().join("new");
        fs::create_dir_all(old.join("nested")).unwrap();
        fs::write(old.join("nested/item"), "data").unwrap();
        copy_legacy(&old, &dest).unwrap();
        assert_eq!(
            fs::read_to_string(dest.join("nested/item")).unwrap(),
            "data"
        );
        assert!(old.join("nested/item").is_file());
    }

    /// Never overwrite an earlier recovery backup.
    #[test]
    fn damaged_files_keep_distinct_backups() {
        let dir = tempfile::tempdir().unwrap();
        for raw in [b"[".as_slice(), b"null", &[255]] {
            fs::write(dir.path().join("config.json"), raw).unwrap();
            assert_eq!(read(dir.path()).unwrap(), "{}");
        }
        assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 4);
    }

    /// Apply test changes through the production storage layer.
    fn merge(dir: &Path, changes: &str) -> io::Result<()> {
        let (data, _) = merged(dir, changes)?;
        replace(dir, &data)
    }

    /// Preserve unrelated settings on multiple saves.
    #[test]
    fn patch_merges_and_invalid_input_is_rejected() {
        let dir = tempfile::tempdir().unwrap();
        merge(dir.path(), r#"{"other":42,"hotkey":"Ctrl+T"}"#).unwrap();
        merge(dir.path(), r#"{"autoTranslate":false}"#).unwrap();
        assert!(merge(dir.path(), "null").is_err());
        let result: Value = serde_json::from_str(&read(dir.path()).unwrap()).unwrap();
        assert_eq!(
            result,
            serde_json::json!({"other":42,"hotkey":"Ctrl+T","autoTranslate":false})
        );
    }
}
