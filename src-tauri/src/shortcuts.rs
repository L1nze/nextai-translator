//! """由 Rust 统一注册快捷键，增量应用更新并在冲突时回滚。"""
use parking_lot::Mutex;
use tauri::AppHandle;
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};

use crate::config::{get_config, Config};
use crate::ocr::start_ocr;
use crate::windows;
use crate::writing::writing_command;

type Bindings = Vec<(Shortcut, ShortcutAction)>;
static ACTIVE: Mutex<Bindings> = Mutex::new(Vec::new());

/// Map each configurable shortcut to a single native action.
fn entries(config: &Config) -> [(Option<&str>, ShortcutAction); 5] {
    [
        (
            config.hotkey.as_deref(),
            ShortcutAction::TranslateSelectedText,
        ),
        (
            config.display_window_hotkey.as_deref(),
            ShortcutAction::ShowTranslatorWindow,
        ),
        (config.ocr_hotkey.as_deref(), ShortcutAction::StartOcr),
        (
            config.quick_translator_hotkey.as_deref(),
            ShortcutAction::ShowQuickTranslator,
        ),
        (config.writing_hotkey.as_deref(), ShortcutAction::Writing),
    ]
}

/// Reject collisions after normalizing key aliases.
fn binding(name: &str, existing: &Bindings) -> Result<Shortcut, String> {
    let key = name
        .parse::<Shortcut>()
        .map_err(|_| format!("Invalid shortcut: {name}"))?;
    if existing.iter().any(|(other, _)| *other == key) {
        return Err(format!("Duplicate shortcut: {name}"));
    }
    Ok(key)
}

/// Dispatch the current action even after keys were swapped.
fn register(app: &AppHandle, key: Shortcut) -> Result<(), String> {
    app.global_shortcut()
        .on_shortcut(key, |_, key, event| {
            if event.state == ShortcutState::Pressed {
                let action = ACTIVE.lock().iter().find(|(k, _)| k == key).copied();
                if let Some((_, action)) = action {
                    action.dispatch();
                }
            }
        })
        .map_err(|e| format!("Cannot register {key}: {e}"))
}

/// Skip malformed legacy bindings independently at startup.
pub fn register_shortcuts_at_startup(app: &AppHandle) {
    let Ok(config) = get_config() else { return };
    let mut bindings = Vec::new();
    for (name, action) in entries(&config) {
        let Some(name) = name.filter(|s| !s.trim().is_empty()) else {
            continue;
        };
        match binding(name, &bindings).and_then(|key| register(app, key).map(|_| key)) {
            Ok(key) => bindings.push((key, action)),
            Err(e) => eprintln!("{e}"),
        }
    }
    *ACTIVE.lock() = bindings;
}

/// Validate all settings before mutating live shortcuts.
fn bindings(config: &Config) -> Result<Bindings, String> {
    let mut next = Vec::new();
    for (name, action) in entries(config) {
        if let Some(name) = name.filter(|s| !s.trim().is_empty()) {
            next.push((binding(name, &next)?, action));
        }
    }
    Ok(next)
}

/// List keys that must be registered or unregistered.
fn difference(a: &Bindings, b: &Bindings) -> Vec<Shortcut> {
    a.iter()
        .map(|(key, _)| *key)
        .filter(|key| !b.iter().any(|(other, _)| key == other))
        .collect()
}

/// Reserve new keys first and undo changes on failure.
pub fn apply(
    app: &AppHandle,
    config: &Config,
    save: impl FnOnce() -> Result<(), String>,
) -> Result<(), String> {
    let next = bindings(config)?;
    let old = ACTIVE.lock().clone();
    let mut added = Vec::new();
    let mut removed = Vec::new();
    let result = (|| {
        for key in difference(&next, &old) {
            register(app, key)?;
            added.push(key);
        }
        for key in difference(&old, &next) {
            app.global_shortcut()
                .unregister(key)
                .map_err(|e| e.to_string())?;
            removed.push(key);
        }
        save()
    })();
    if let Err(error) = result {
        for key in added {
            let _ = app.global_shortcut().unregister(key);
        }
        for key in removed {
            if let Err(e) = register(app, key) {
                eprintln!("{e}");
            }
        }
        return Err(error);
    }
    *ACTIVE.lock() = next;
    Ok(())
}

#[derive(Clone, Copy)]
enum ShortcutAction {
    TranslateSelectedText,
    ShowTranslatorWindow,
    StartOcr,
    ShowQuickTranslator,
    Writing,
}

impl ShortcutAction {
    /// Run native work outside the hotkey thread.
    fn dispatch(self) {
        match self {
            ShortcutAction::TranslateSelectedText => {
                tauri::async_runtime::spawn(async move {
                    windows::show_translator_window_with_selected_text_command().await
                });
            }
            ShortcutAction::ShowTranslatorWindow => {
                tauri::async_runtime::spawn(async move {
                    windows::show_translator_window_command().await
                });
            }
            ShortcutAction::ShowQuickTranslator => {
                tauri::async_runtime::spawn(async move {
                    windows::show_quick_translator_window_command().await
                });
            }
            // OCR and writing run long synchronous pipelines (screenshot +
            // recognition, clipboard/enigo input); keep them off the
            // plugin's hotkey dispatch thread.
            ShortcutAction::StartOcr => {
                std::thread::spawn(start_ocr);
            }
            ShortcutAction::Writing => {
                std::thread::spawn(writing_command);
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Aliases may not bind two actions to one key.
    #[test]
    fn rejects_colliding_keys() {
        let config = Config {
            hotkey: Some("Ctrl+T".into()),
            ocr_hotkey: Some("Control+KeyT".into()),
            ..Config::default()
        };
        assert!(bindings(&config).err().unwrap().contains("Duplicate"));
    }

    /// Reassign keys without releasing either registration.
    #[test]
    fn swapping_keys_preserves_registrations() {
        let mut config = Config {
            hotkey: Some("Ctrl+T".into()),
            ocr_hotkey: Some("Ctrl+G".into()),
            ..Config::default()
        };
        let old = bindings(&config).unwrap();
        std::mem::swap(&mut config.hotkey, &mut config.ocr_hotkey);
        let next = bindings(&config).unwrap();
        assert!(difference(&old, &next).is_empty());
        assert_eq!(difference(&next, &vec![]).len(), 2);
    }

    /// Verify a failed save does not steal or lose live bindings.
    #[cfg(target_os = "windows")]
    #[test]
    #[ignore = "uses the Windows desktop shortcut manager"]
    fn rollback_live_shortcut_on_save_failure() {
        let mut context = tauri::generate_context!();
        context.config_mut().app.tray_icon = None;
        let app = tauri::Builder::default()
            .any_thread()
            .plugin(tauri_plugin_global_shortcut::Builder::new().build())
            .build(context)
            .unwrap();
        let old = "Ctrl+Alt+Shift+F23";
        let next = "Ctrl+Alt+Shift+F24";
        let mut config = Config {
            hotkey: Some(old.into()),
            ..Config::default()
        };
        apply(app.handle(), &config, || Ok(())).unwrap();
        config.hotkey = Some(next.into());
        assert!(apply(app.handle(), &config, || Err("disk full".into())).is_err());
        assert!(app.global_shortcut().is_registered(old));
        assert!(!app.global_shortcut().is_registered(next));
        apply(app.handle(), &Config::default(), || Ok(())).unwrap();
        assert!(!app.global_shortcut().is_registered(old));
    }
}
