//! """按需创建主窗口，保留首个输入直到前端完成监听并领取。"""
use crate::{windows, APP_HANDLE};
use parking_lot::Mutex;
use std::time::{Duration, Instant};
use tauri::{Emitter, Manager};

#[derive(Default)]
struct Pending {
    selection: Option<String>,
    writing: Option<(Instant, String)>,
}

static INPUT: Mutex<Pending> = Mutex::new(Pending {
    selection: None,
    writing: None,
});

impl Pending {
    /// Take each text at most once, independent of event order.
    fn take(&mut self, writing: bool) -> Option<String> {
        if writing {
            self.writing.take().map(|(_, text)| text)
        } else {
            self.selection.take()
        }
    }

    /// Expire only the unclaimed writing request that started the timer.
    fn expire(&mut self, started: Instant) -> bool {
        if self
            .writing
            .as_ref()
            .is_some_and(|(time, _)| *time == started)
        {
            self.writing = None;
            return true;
        }
        false
    }
}

/// Ensure silent startup has a translator to handle the event.
fn notify(name: &str) {
    let Some(app) = APP_HANDLE.get() else { return };
    if app
        .get_webview_window(windows::TRANSLATOR_WIN_NAME)
        .is_none()
    {
        windows::get_translator_window(false, false, false);
    }
    if let Err(e) = app.emit_to(windows::TRANSLATOR_WIN_NAME, name, ()) {
        eprintln!("Failed to notify translator: {e}");
    }
}

/// Keep only the latest selection when the view is still loading.
pub fn send_text(text: String) {
    if text.trim().is_empty() {
        return;
    }
    if let Some(app) = APP_HANDLE.get() {
        let _ = app.emit_to(windows::INLINE_LOOKUP_WIN_NAME, "change-text", &text);
    }
    INPUT.lock().selection = Some(text);
    notify("selection-ready");
}

/// Release writing if its consumer never starts.
pub fn writing_text(text: String) {
    let started = Instant::now();
    INPUT.lock().writing = Some((started, text));
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(Duration::from_secs(15)).await;
        if INPUT.lock().expire(started) {
            crate::writing::finish_writing();
        }
    });
    notify("writing-ready");
}

/// Only the translator can consume the pending input.
#[tauri::command]
#[specta::specta]
pub fn take_pending_input(window: tauri::WebviewWindow, writing: bool) -> Option<String> {
    if window.label() != windows::TRANSLATOR_WIN_NAME {
        return None;
    }
    INPUT.lock().take(writing)
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A late first listener and its event cannot deliver twice.
    #[test]
    fn claims_cold_inputs_independently_once() {
        let now = Instant::now();
        let mut pending = Pending {
            selection: Some("selection".into()),
            writing: Some((now, "writing".into())),
        };
        assert_eq!(pending.take(false).as_deref(), Some("selection"));
        assert_eq!(pending.take(false), None);
        assert_eq!(pending.take(true).as_deref(), Some("writing"));
        assert!(!pending.expire(now));
    }

    /// Old timers never release a later writing request.
    #[test]
    fn expires_only_the_matching_unclaimed_input() {
        let now = Instant::now();
        let mut pending = Pending {
            writing: Some((now, "writing".into())),
            ..Pending::default()
        };
        assert!(!pending.expire(now + Duration::from_secs(1)));
        assert!(pending.expire(now));
        assert!(pending.take(true).is_none());
    }
}
