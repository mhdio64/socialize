---
status: accepted
---

# Embed official web apps in isolated sessions instead of unofficial APIs

We decided to host each Platform's official web application inside an isolated browser session wrapped in a BoardUI desktop shell, rather than building a custom unified inbox over unofficial APIs or scrapers.

## Considered Options

- **Official web apps in isolated sessions (chosen)**: Genuine browser runtime, standard login/2FA/passkey flows, and full feature parity across all 8 platforms with minimal risk of automated-client or suspicious-activity bans.
- **Custom unified UI via unofficial APIs / scraping (rejected)**: Gives a uniform messaging UI, but violates platform anti-bot defenses and frequently leads to account flags, rate limits, checkpoints, or permanent bans — especially on Instagram, Facebook, WhatsApp, and X.

## Consequences

- Each Platform keeps its native web interface; the app focuses on isolation, security, Master Password locking, Network Routing, and cross-account switching.
- Platform-specific web capabilities and limitations (for example, mobile-first registration or web calling limits) are inherited as-is.
