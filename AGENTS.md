# Repository Guidelines

## Project Structure & Module Organization
- `src/tauri/` contains desktop windows. `src/common/` holds React components, translation engines, hooks and local data services.
- `src-tauri/` contains the Rust backend, platform assets and Tauri packaging.
- `public/` holds static assets. `scripts/` contains build helpers. Outputs go to `dist/` and installers to `release/`.

## Build, Test, and Development Commands
- Use the pnpm version pinned in `package.json`. Run `pnpm install` and `pnpm dev` for desktop development.
- `pnpm build-renderer` type-checks and bundles the UI. `pnpm build` packages the desktop app. `pnpm clean` resets `dist/`.
- `pnpm test` runs Vitest. `pnpm lint`, `pnpm lint:fix` and `pnpm format` check and format the frontend.

## Coding Style & Naming Conventions
TypeScript + React 18 (with Styletron) is the primary stack. Keep 4-space indentation, single quotes, and trailing commas—Prettier enforces this, so format before pushing. Components stay in `PascalCase`, hooks/utilities in `camelCase`, and constants in `SCREAMING_SNAKE_CASE`. Reuse helpers from `src/common` instead of duplicating logic, and keep staged files lint-clean to satisfy the pre-commit hook.

## Testing Guidelines
Keep Vitest tests next to the code (`__tests__/foo.test.ts` or `foo.spec.ts`). Mock remote APIs and keep snapshots deterministic. Run `pnpm test` and `pnpm build-renderer` before review. For native changes run `cargo test --locked --manifest-path src-tauri/Cargo.toml` and verify affected desktop flows.

## Commit & Pull Request Guidelines
Use concise imperative commits (`fix:`, `feat:`, `chore:`) with optional scopes and issue numbers. PRs should describe the change, show UI changes, and list verification commands and desktop platforms tested. Request review after lint and tests pass and diffs are free of secrets.

## Security & Configuration Tips
Never commit API keys or user artifacts; rely on runtime configuration via the in-app settings or local `.env` files ignored by git. When adding providers, document required environment keys under `docs/` and guard sensitive defaults behind toggles in `src/common`.
