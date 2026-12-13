# 0060 yaa updates itself

Status: decided, 2026-11-29; macOS and Windows added 2026-12-13. Supersedes the auto-update points of `0003-v1-scope.md`; its other points stand.

Context: 0003 left auto-update out of the first release. The user wants an installed yaa that keeps itself current.

Decision:
- electron-updater 6.8.11 against the repository's GitHub releases, which need no token. Electron's own updater has no Linux support.
- A check after the start and every four hours, switched off by `updates.automatic`, and a command to check at once. A new release downloads by itself.
- Installing never restarts on its own: the footer offers a restart, asked twice while agents work. An AppImage and a Windows install also install when the app quits. A deb or rpm asks for a password through `pkexec`, so it installs only on that restart.
- macOS: Squirrel.Mac, which electron-updater uses there, installs only an update signed by the same developer as the running app, which an ad-hoc signature cannot be (`0059-packages-and-releases.md`). So the macOS app checks without downloading, and a newer release shows as available: the footer's Download opens its release page.
- Main runs electron-updater; core decides when to check and holds the state the renderer shows.

Tried: two AppImages built against a local server; 0.0.1 downloaded 0.0.2 and replaced itself both on "Restart to update", which started the new one, and on quit. Updating a deb or rpm, and a Windows install, is unverified.

Consequences: the release files are not signed; an update is checked against the SHA-512 in `latest-linux.yml`, which comes from the same release, so whoever can publish a release can update every install. A bad release is fixed by releasing a higher version.
