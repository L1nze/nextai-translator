//! """读取桌面设置，串行合并修改并刷新内存缓存。"""
use parking_lot::Mutex;
use std::path::PathBuf;
use tauri::Manager;
use tauri::{path::BaseDirectory, AppHandle};

use serde::{Deserialize, Serialize};

use crate::APP_HANDLE;

#[derive(serde::Serialize, serde::Deserialize, Debug, Clone, specta::Type, tauri_specta::Event)]
pub struct ConfigUpdatedEvent;

#[derive(Debug, Default, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Config {
    pub hotkey: Option<String>,
    pub display_window_hotkey: Option<String>,
    pub ocr_hotkey: Option<String>,
    pub quick_translator_hotkey: Option<String>,
    pub writing_hotkey: Option<String>,
    pub writing_newline_hotkey: Option<String>,
    pub restore_previous_position: Option<bool>,
    pub always_show_icons: Option<bool>,
    pub allow_using_clipboard_when_selected_text_not_available: Option<bool>,
    pub automatic_check_for_updates: Option<bool>,
    pub hide_the_icon_in_the_dock: Option<bool>,
    pub use_compact_lookup: Option<bool>,
    pub show_selection_icon: Option<bool>,
}

static CONFIG_CACHE: Mutex<Option<Config>> = Mutex::new(None);

pub fn get_config() -> Result<Config, Box<dyn std::error::Error>> {
    // Called from mouse-hook callbacks and tray creation; never panic here.
    let app_handle = APP_HANDLE
        .get()
        .ok_or("app handle is not initialized yet")?;
    get_config_by_app(app_handle)
}

pub fn get_config_by_app(app: &AppHandle) -> Result<Config, Box<dyn std::error::Error>> {
    let conf = _get_config_by_app(app);
    match conf {
        Ok(conf) => Ok(conf),
        Err(e) => {
            println!("get config failed: {}", e);
            Err(e)
        }
    }
}

pub fn _get_config_by_app(app: &AppHandle) -> Result<Config, Box<dyn std::error::Error>> {
    let mut cache = CONFIG_CACHE.lock();
    if let Some(config_cache) = cache.as_ref() {
        return Ok(config_cache.clone());
    }
    let config_content = read_settings(app)?;
    // A config that fails typed deserialization (e.g. a field written with a
    // wrong type by some older version) must never prevent startup: the very
    // first get_config() happens while building the tray, before any window
    // exists, so an error here used to kill the app before anything appeared
    // on screen. Fall back to defaults and leave the file alone - the webview
    // reads it as untyped JSON and may still be perfectly happy with it.
    let config: Config = serde_json::from_str(&config_content).unwrap_or_else(|e| {
        println!("config.json does not match the expected schema ({e}), using defaults");
        Config::default()
    });
    cache.replace(config.clone());
    Ok(config)
}

pub fn clear_config_cache() {
    CONFIG_CACHE.lock().take();
}

/// Locate the current and legacy configuration folders.
fn config_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let base = app
        .path()
        .resolve("", BaseDirectory::Config)
        .map_err(|e| e.to_string())?;
    let dir = base.join("xyz.yetone.apps.openai-translator");
    let legacy = base.join("xyz.yetone.apps.nextai-translator");
    crate::config_file::prepare(&legacy, &dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

/// Read valid JSON or recover a damaged file.
fn read_settings(app: &AppHandle) -> Result<String, String> {
    crate::config_file::read(&config_dir(app)?).map_err(|e| e.to_string())
}

/// Read settings without racing another window's save.
#[tauri::command]
#[specta::specta]
pub fn get_config_content(app: AppHandle) -> Result<String, String> {
    let _guard = CONFIG_CACHE.lock();
    read_settings(&app)
}

/// Atomically apply only the changed settings.
#[tauri::command]
#[specta::specta]
pub fn save_config(app: AppHandle, changes: String) -> Result<(), String> {
    let mut cache = CONFIG_CACHE.lock();
    let dir = config_dir(&app)?;
    let (data, rebind) = crate::config_file::merged(&dir, &changes).map_err(|e| e.to_string())?;
    let save = || crate::config_file::replace(&dir, &data).map_err(|e| e.to_string());
    if rebind {
        let next: Config = serde_json::from_slice(&data).map_err(|e| e.to_string())?;
        crate::shortcuts::apply(&app, &next, save)?;
    } else {
        save()?;
    }
    cache.take();
    Ok(())
}
