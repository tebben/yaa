# 0088 Keyring: the OS keyring from core

Status: decided, 2026-12-01. Changed 2026-12-13 for K4, when the core left Electron's main process (`0018-core-transport-messageport.md`). Settles how core stores connector secrets (`docs/spec/11-platform-services.md`).

Context: core runs as a headless Node service, also while no window runs, so it cannot ask main's `safeStorage` for every secret. Sign-in tokens for Microsoft 365 must be read by bots and syncs while yaa's window is closed.

Decision:
- Core stores each secret in the OS keyring itself through `@napi-rs/keyring` 2.1.2 (MIT; prebuilt binaries, no build step): macOS Keychain, Windows Credential Manager, Secret Service on Linux. The service is `yaa`, the account `<plugin>/<key>`. The `secrets` table keeps only which keys exist.
- When the keyring is unavailable (on Linux, no Secret Service) storing or reading a secret rejects rather than keeping plain text.
- A secret an earlier version stored as `safeStorage` ciphertext moves into the keyring on its first read: core asks the app to decrypt it, stores it in the keyring and drops the ciphertext. Without a window it waits until one connects.

Rejected: main's `safeStorage` with ciphertext in SQLite (the choice until K4), which needs Electron's main process for every read, so a headless core could not reach a secret.

Consequences: one native addon in core, marked external in its bundle and unpacked from the asar. Jira and other connectors still refuse to connect on a system without a keyring. Headless Linux CI must not need a keyring to launch.
