---
status: accepted
---

# Encrypt Chromium partitions as archived Vault blobs on lock and exit

Chromium does not natively accept a custom passphrase to encrypt an entire profile partition directory (cookies, IndexedDB, localStorage, service workers); its OS keychain integration only protects selected cookie fields and can fall back weakly on Linux. To fulfill the Master Password disk-encryption requirement across Linux, Windows, and macOS, active Account Profile partitions run in a private `0700` temporary directory while unlocked (preferring `tmpfs` on Linux when available, with disposable HTTP cache excluded). On clean lock or exit, persistent session files are packed and encrypted into the Vault (`Argon2id + AES-256-GCM`) and the temp directory is removed; stale temp folders from unexpected shutdowns are wiped on the next launch.

## Considered Options

- **Encrypted Session Archive (chosen)**: True Master Password protection over all persisted session storage on every OS, zero persistent plaintext site data at rest.
- **OS full-disk encryption + Chromium `safeStorage` only (rejected)**: Crash-safe and simpler, but leaves localStorage/IndexedDB/metadata unencrypted against an app-level threat model on unencrypted disks or keyring-less Linux setups.

## Consequences

- A sudden power loss or hard crash while unlocked can lose session writes made since the last clean lock/flush.
- Switching between unlocked Account Profiles or locking/unlocking must cleanly release Chromium file handles before archiving or restoring session files.
- Cross-device/cross-OS backup imports may still trigger platform re-authentication or 2FA due to changed IP or hardware environment.
