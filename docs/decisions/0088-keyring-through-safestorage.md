# 0088 Keyring through Electron safeStorage

Status: decided, 2026-12-01. Settles how core stores connector secrets (`docs/spec/11-platform-services.md`).

Context: core runs in a separate Node utility process while Electron's `safeStorage` API lives in the main process. Putting libsecret/Keychain/DPAPI directly in core would require native bindings and platform-specific builds; `safeStorage` already wraps macOS Keychain, Windows DPAPI, and Secret Service / KWallet on Linux inside Electron. On Linux without a running Secret Service or KWallet, `safeStorage` falls back to `"basic_text"` or `"unknown"`.

Decision:
- Core stores ciphertext in SQLite (`secrets`) and sends encrypt, decrypt and status requests over process-control IPC to main's `safeStorage` (`apps/desktop/lib/keyring.ts`).
- When the platform keyring is unavailable — including Linux `"basic_text"` and `"unknown"` backends — encrypting or decrypting rejects rather than storing plaintext.

Consequences: no native keyring addon is needed in core, and Jira refuses to connect on systems without an active keyring. Headless Linux CI smoke runs that inspect Jira must work safely with `safeStorage` available or unavailable without crashing.
