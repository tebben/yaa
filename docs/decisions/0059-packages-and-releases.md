# 0059 Packages and releases before M6

Status: decided, 2026-11-29.

Context: the plan put packaging and releases in M6. The user wants an installed yaa to use while building it.

Decision:
- AppImage, deb and rpm for Linux x64, and releases from GitHub Actions, land now. The rest of M6 stays there.
- electron-builder 26.18.1 with `toolsets.appimage: "1.0.3"`, the static runtime that needs no libfuse2. Its launcher adds `--no-sandbox` only when `unshare -Ur true` fails. Version 27 was still alpha.
- release-please opens a pull request from the conventional commit titles; merging it is the release. Rejected: tags made by hand, which leave the version and notes to hand, and releasing every merge, which ships half-finished work.
- The packages are built in an `ubuntu:22.04` container, uploaded to a draft release with checksums and a build provenance attestation, then published. The AppImage passes the smoke test first.
- Packages are not signed.

Tried: the smoke test passes on the AppImage on Arch under Xvfb; launch 0.9 s. With AppImageLauncher installed an AppImage opens its dialog first; `APPIMAGELAUNCHER_DISABLE` skips it.

Consequences: database migrations in a released version have shipped and are never edited. The pull request release-please opens starts no checks unless the repository has a `RELEASE_PLEASE_TOKEN` secret; without it, closing and reopening the pull request starts them. Actions must be allowed to open pull requests in the repository's settings.
