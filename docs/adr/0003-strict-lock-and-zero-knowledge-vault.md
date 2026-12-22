---
status: accepted
---

# Enforce Strict Lock with zero-knowledge Vault and natural anti-detection

When locked (by idle timeout, manual shortcut, or system sleep), the app performs a Strict Lock: all live Account Profile views are unmounted and the Vault decryption key is cleared from memory. The Vault is zero-knowledge (Master Password plus an optional Recovery Key; OS biometric/keychain unlock is opt-in and never replaces the Master Password). Anti-detection relies on genuine, up-to-date Chromium with isolated storage, stripped `Electron/` UA tokens, WebRTC IP-leak protection under proxies, and optional manual locale/timezone matching — never randomized fingerprint spoofing or injected automation scripts.

## Consequences

- Live notifications and unread badges pause while the app is locked, and pages reload on unlock.
- Forgetting both the Master Password and Recovery Key permanently forfeits access to the Vault; the only recovery is wiping the Vault and logging in again.
