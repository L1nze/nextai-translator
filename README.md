# NextAI Translator

A Windows desktop translation tool. Record and save a hotkey in Settings,
then select text in another app and press the hotkey to translate it.

## Features

-   Global-hotkey translation of selected text
-   Quick Translator uses selected text or the word and line under the pointer in apps that support Windows UI Automation
-   Screenshot OCR translation
-   Writing mode: translate text into any input box while typing
-   Text-to-speech playback
-   Multiple LLM providers plus free machine-translation engines
-   Auto-updater and NSIS installer

## Development

```bash
pnpm install
pnpm dev        # Tauri dev shell with HMR
pnpm test       # unit tests
pnpm build      # package; installer lands in release/
pnpm release <version> [notes]   # signed release artifacts in release/v<version>/
```

Use Node 22, pnpm 9.1.3, stable Rust, MSVC, and WebView2.

## Updates

Pushing a `vX.Y.Z` tag runs the Windows checks and publishes the signed installer and `latest.json`. Configure the `TAURI_SIGNING_PRIVATE_KEY` repository secret and, if needed, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`.

The app checks this repository's releases for updates. The updater signing
key lives at `src-tauri/keys/updater.key` — never commit it, and keep a
backup: losing it breaks all future auto-updates.

## License

AGPL-3.0
