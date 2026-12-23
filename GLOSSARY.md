# Socialize

A local, cross-platform desktop application for securely accessing multiple social and messaging platforms through isolated official web sessions protected by a master password.

## Language

**Platform**:
One of the supported social or messaging networks (Instagram, Facebook, WhatsApp, X, Telegram, Bale, Eitaa, Reddit).
_Avoid_: App, Service, Channel

**Account Profile**:
A distinct, isolated user identity on a Platform with its own storage, Session, and Network Route.
_Avoid_: Account, Workspace, Tab, Container

**Session**:
The live or persisted browser login state belonging to an Account Profile, including cookies, tokens, and site storage.
_Avoid_: Account, Login, Cache

**Vault**:
The encrypted local store on disk containing Account Profiles, Sessions, and application settings.
_Avoid_: Database, Cloud store, Config folder

**Master Password**:
The single user-chosen passphrase that locks the application interface and protects access to the Vault.
_Avoid_: Login password, App PIN

**Recovery Key**:
A one-time backup secret generated during initial setup that can unlock the Vault and reset the Master Password if forgotten.
_Avoid_: Reset code, Backup password

**Network Route**:
The connection policy assigned globally or overridden per Account Profile — Direct, System, or Proxy.
_Avoid_: VPN, Tunnel

**Media Capture**:
The transient, RAM-only record of media files (images, video, audio) passively observed in an Account Profile's Chromium network layer during normal browsing, cleared on account suspend or Vault lock.
_Avoid_: Scraper, Media cache, Sniffer
