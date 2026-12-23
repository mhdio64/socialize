---
status: accepted
---

# Passive network-layer Media Capture and native context menu over DOM script injection

We decided to support media downloading and text copying across all 8 Platforms through (1) a native Electron right-click context menu using Chromium's built-in edit/download primitives and (2) passive, RAM-only observation of loaded media responses inside each Account Profile's `webRequest.onCompleted` layer, rather than injecting persistent DOM scripts, CSS overrides, or bundling `ffmpeg` for HLS/DASH segment merging.

## Considered Options

- **Native context menu + passive `webRequest` capture (chosen)**: Zero DOM/CSS mutations, zero extra network requests, exact same `Session` and `Network Route` on user-triggered downloads, HTTP `Range` resume for large single-file media, and strict RAM-only clearing on suspend or **Strict Lock**.
- **Injected DOM download buttons / `user-select` overrides (rejected)**: Directly violates [ADR-0001](./0001-official-web-sessions-over-unofficial-apis.md) and creates detectable runtime modifications on anti-bot-sensitive Platforms (especially Instagram, Facebook, and X).
- **Bundled `ffmpeg` for HLS/DASH merging (rejected for this phase)**: Adds ~80–120 MB per OS installer; deferred until needed.

## Consequences

- Direct images, audio, and single-file videos (`mp4`, `webm`, `mov`, `m4v`, `jpg`, `png`, `webp`, `gif`, `avif`) can be saved manually with Save Dialog and zero auto-open.
- Segmented multi-stream (`m3u8` / DASH) media is out of scope for direct merging in this phase.
- Captured media metadata never touches disk or logs and is wiped immediately on **Strict Lock** or profile suspend/deletion.
