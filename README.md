# Socialize

A 100% local, cross-platform desktop application for securely accessing **Instagram, Facebook, WhatsApp, X, Telegram, Bale, Eitaa, and Reddit** inside isolated official Chromium web sessions wrapped in a **BoardUI** shell (Persian RTL default with English LTR toggle), protected by a zero-knowledge **Master Password** **Vault** and **Strict Lock**.

## Docs

- Domain vocabulary: [`GLOSSARY.md`](./GLOSSARY.md)
- Architectural decisions: [`docs/adr/`](./docs/adr/)
  - `0001`: Official web sessions over unofficial APIs
  - `0002`: Electron with hardened `WebContentsView` over Tauri
  - `0003`: Strict Lock, zero-knowledge Vault, and natural anti-detection
  - `0004`: Encrypted Session Archive in private temp directories (`tmpfs` preferred on Linux)

## Development

```bash
pnpm install
# pnpm 12 requires approving Electron's postinstall script once to download the desktop binary:
pnpm approve-builds

pnpm dev        # Run Electron + Vite in development
pnpm typecheck  # Type-check main, preload, shared, renderer, and tests
pnpm test       # Run Vitest unit & integration suites
pnpm build      # Build production bundles into out/
pnpm test:e2e   # Run Playwright Electron smoke test against out/main/index.js
```

## Cross-Platform Packaging

Installers are built with `electron-builder` (configured in `electron-builder.yml`) and output to `release/`:

- **Linux** (`AppImage` & `.deb`): `pnpm package:linux`
- **Windows** (`NSIS` `.exe`): `pnpm package:win`
- **macOS** (`.dmg`, unsigned/ad-hoc): `pnpm package:mac`
- **Unpacked directory** (local sanity check): `pnpm package:dir`

> **Code-signing & notarization note:** Initial local builds for macOS (`identity: null`) and Windows are unsigned. Commercial Apple Developer code-signing/notarization and Windows EV code-signing are intentionally deferred to public release packaging.

## Security Model Summary

- **Zero-knowledge Vault:** `Argon2id + AES-256-GCM` with dual wrapped slots (Master Password + one-time Recovery Key). Opt-in OS keychain/biometric quick-unlock is disabled by default and cleared automatically on password change, Recovery Key reset, disable, or wipe.
- **Strict Lock & Encrypted Session Archive:** Active unlocked partitions run in private `0700` temp dirs (preferring `$XDG_RUNTIME_DIR`/`tmpfs` on Linux) with HTTP cache disabled. On lock or clean quit, views unmount, persistent session state is encrypted into the Vault, temp dirs are removed, and the DEK is zeroed from memory. Orphaned temp dirs from unexpected shutdowns are wiped on startup.
- **Natural Anti-Detection & Network Routing:** Genuine Chromium engine with stripped `Electron/` and app-name UA tokens, zero automation flags, zero injected DOM scripts, per-Account Profile Network Routes (`Direct`, `System`, authenticated `HTTP`/`SOCKS5` proxy), fail-closed proxy behavior, and automatic WebRTC IP-leak protection (`disable_non_proxied_udp`) under proxied routes.
- **Zero Telemetry & Opt-Out Updates:** No backend server, no cloud sync, and no usage tracking. By default, Socialize checks GitHub Releases once on startup to show an in-app update alert (toggleable in Settings) and supports explicit user-confirmed in-app download & install via `electron-updater` on Linux `AppImage` and Windows `NSIS` (always executing **Strict Lock** before restarting). Linux `.deb` and unsigned macOS builds open the release download page cleanly.
