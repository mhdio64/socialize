---
status: accepted
---

# Use Electron with hardened WebContentsView over Tauri

We decided to build the desktop runtime on Electron (with React, Tailwind CSS v4, and BoardUI for the shell, and hardened `WebContentsView` instances for each Account Profile) instead of Tauri.

## Considered Options

- **Electron with bundled Chromium (chosen)**: Delivers a consistent, mainstream Chromium engine and TLS/browser fingerprint across Linux, Windows, and macOS; supports isolated persistent partitions and per-partition proxies natively; handles WhatsApp Web, Telegram Web, Instagram, X, Facebook, Reddit, Bale, and Eitaa reliably.
- **Tauri with OS WebViews (rejected)**: Smaller binary footprint, but relies on WebKitGTK on Linux, which has compatibility gaps with modern web messaging apps/media calls, produces a rarer fingerprint that increases suspicious-login risk, and complicates per-session proxy and storage isolation.

## Consequences

- Larger installer size and higher baseline RAM usage than Tauri.
- Requires strict Electron hardening (`contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, strict IPC validation, and hiding/unmounting native `WebContentsView` bounds for modals and lock screens).
