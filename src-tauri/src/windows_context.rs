//! """快速翻译在浮层获得焦点前读取选区或鼠标下的文本，不修改剪贴板。"""
use crate::ax_context::AxContext;
use parking_lot::Mutex;
use std::time::Duration;
use windows::Win32::Foundation::POINT;
use windows::Win32::System::Com::{
    CoCreateInstance, CoInitializeEx, CoUninitialize, CLSCTX_INPROC_SERVER, COINIT_MULTITHREADED,
};
use windows::Win32::UI::Accessibility::{
    CUIAutomation, IUIAutomation, IUIAutomationElement, IUIAutomationTextPattern, TextUnit_Line,
    TextUnit_Word, UIA_TextPatternId,
};

static SNAPSHOT: Mutex<Option<(AxContext, bool)>> = Mutex::new(None);

/// Refuse protected fields and the translator's own UI.
fn pattern(element: &IUIAutomationElement) -> Option<IUIAutomationTextPattern> {
    unsafe {
        if element.CurrentIsPassword().ok()?.as_bool()
            || element.CurrentProcessId().ok()? as u32 == std::process::id()
        {
            return None;
        }
        element.GetCurrentPatternAs(UIA_TextPatternId).ok()
    }
}

/// Read the first nonempty selection, capped at 4K characters.
fn selection(client: &IUIAutomation) -> Option<String> {
    unsafe {
        let focused = client.GetFocusedElement().ok()?;
        let ranges = pattern(&focused)?.GetSelection().ok()?;
        let text = ranges.GetElement(0).ok()?.GetText(4096).ok()?.to_string();
        Some(text.trim().to_owned()).filter(|s| !s.is_empty())
    }
}

/// Read just the pointed word and its line.
fn hover(client: &IUIAutomation, point: POINT) -> Option<(String, String)> {
    unsafe {
        let element = client.ElementFromPoint(point).ok()?;
        let range = pattern(&element)?.RangeFromPoint(point).ok()?;
        range.ExpandToEnclosingUnit(TextUnit_Word).ok()?;
        let word = range.GetText(160).ok()?.to_string();
        let line = range
            .ExpandToEnclosingUnit(TextUnit_Line)
            .and_then(|_| range.GetText(600))
            .map(|s| s.to_string())
            .unwrap_or_default();
        Some((word.trim().to_owned(), line.trim().to_owned()))
    }
}

/// Release all automation objects before closing the COM apartment.
fn read_context() -> Option<AxContext> {
    let (x, y) = crate::windows::get_mouse_location().ok()?;
    let client: IUIAutomation =
        unsafe { CoCreateInstance(&CUIAutomation, None, CLSCTX_INPROC_SERVER) }.ok()?;
    let mut ctx = AxContext {
        mouse_x: x,
        mouse_y: y,
        ..AxContext::default()
    };
    if let Some(text) = selection(&client) {
        ctx.truncated = text.encode_utf16().count() >= 4096;
        ctx.selected_text = text;
    } else if let Some((word, line)) = hover(&client, POINT { x, y }) {
        ctx.hovered_text = word;
        if !line.is_empty() {
            ctx.paragraphs.push(line);
        }
    }
    Some(ctx)
}

/// Run UI Automation outside the WebView thread.
fn read() -> AxContext {
    unsafe {
        if CoInitializeEx(None, COINIT_MULTITHREADED).is_err() {
            return AxContext::default();
        }
        let context = read_context();
        CoUninitialize();
        context.unwrap_or_default()
    }
}

/// Keep a slow accessibility provider from blocking the overlay.
pub async fn capture() {
    let worker = tokio::task::spawn_blocking(read);
    let context = tokio::time::timeout(Duration::from_millis(1200), worker)
        .await
        .ok()
        .and_then(Result::ok)
        .unwrap_or_default();
    *SNAPSHOT.lock() = Some((context, true));
}

/// Reuse the pre-show snapshot once, then support re-detection.
pub fn narrow() -> AxContext {
    let first = {
        let mut snapshot = SNAPSHOT.lock();
        snapshot
            .as_mut()
            .and_then(|(ctx, fresh)| std::mem::take(fresh).then(|| ctx.clone()))
    };
    let mut ctx = first.unwrap_or_else(|| {
        let ctx = read();
        *SNAPSHOT.lock() = Some((ctx.clone(), false));
        ctx
    });
    if !ctx.hovered_text.is_empty() {
        ctx.paragraphs.clear();
    }
    ctx
}

/// Include the line from the same pointer position.
pub fn wide() -> AxContext {
    SNAPSHOT
        .lock()
        .as_ref()
        .map(|(ctx, _)| ctx.clone())
        .unwrap_or_default()
}

/// Drop screen text when the overlay closes.
pub fn clear() {
    SNAPSHOT.lock().take();
}
