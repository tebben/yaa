# 0059 Packages and releases before M6

Status: decided, 2026-11-29; macOS and Windows added 2026-12-13.

Context: the plan put packaging and releases in M6. The user wants an installed yaa to use while building it, and later (2026-12-13) builds for macOS and Windows, unsigned, from GitHub, never in an app store.

Decision:
- AppImage, deb and rpm for Linux x64, and releases from GitHub Actions, land now. The rest of M6 stays there.
- macOS on Apple silicon (a dmg and a zip) and Windows x64 (an NSIS installer for the user alone) join the same releases, each built on GitHub's runner for its system, and smoke tested there on the app as packaged.
- Nothing is signed with a paid certificate. The macOS app is signed ad hoc, without the hardened runtime; Gatekeeper blocks its first start until the user allows it, and it cannot replace itself (`0060-auto-update.md`). Windows' SmartScreen warns about each new installer.
- electron-builder 26.18.1 with `toolsets.appimage: "1.0.3"`, the static runtime that needs no libfuse2. Its launcher adds `--no-sandbox` only when `unshare -Ur true` fails. Version 27 was still alpha.
- release-please opens a pull request from the conventional commit titles; merging it is the release. Rejected: tags made by hand, which leave the version and notes to hand, and releasing every merge, which ships half-finished work.
- The packages are built in an `ubuntu:22.04` container, uploaded to a draft release with checksums and a build provenance attestation, then published. The AppImage passes the smoke test first.
- Rejected: Apple's Developer ID ($99 a year) and a Windows code signing certificate, which only remove the warnings and, on macOS, allow self-update; reconsider if Mac or Windows users become a real group. The SignPath Foundation's free signing for open source projects is an option for Windows not yet applied for.

Tried: the smoke test passes on the AppImage on Arch under Xvfb; launch 0.9 s. With AppImageLauncher installed an AppImage opens its dialog first; `APPIMAGELAUNCHER_DISABLE` skips it.

Consequences: database migrations in a released version have shipped and are never edited. The pull request release-please opens starts no checks unless the repository has a `RELEASE_PLEASE_TOKEN` secret; without it, closing and reopening the pull request starts them. Actions must be allowed to open pull requests in the repository's settings.
