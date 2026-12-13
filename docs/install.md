# Installing yaa

yaa runs on x86-64 Linux with glibc 2.35 or later (Ubuntu 22.04 or newer, and current Fedora and Arch), on macOS on Apple silicon, and on x86-64 Windows. Each [release](https://github.com/tebben/yaa/releases/latest) has an AppImage, a deb and an rpm, a macOS disk image, and a Windows installer.

You also need `git` (on Windows, [Git for Windows](https://git-scm.com/download/win), whose bash runs worktree setup commands), and the agent you want to use: [Claude Code](https://code.claude.com/docs) (`claude`), GitHub Copilot CLI (`copilot`), Antigravity CLI (`agy`) or Pi (`pi`), signed in. Claude chats need `npm` too: the first one downloads the Claude Code adapter, which yaa may not ship.

## AppImage (any distribution)
```sh
mkdir -p ~/Applications && cd ~/Applications
curl -LO https://github.com/tebben/yaa/releases/latest/download/yaa-linux-x86_64.AppImage
chmod +x yaa-linux-x86_64.AppImage
./yaa-linux-x86_64.AppImage
```
Keep it in a folder you can write to, so it can update itself. To have it in your application launcher, use [AppImageLauncher](https://github.com/TheAssassin/AppImageLauncher) ("Integrate and run") or [Gear Lever](https://github.com/mijorus/gearlever), or save this as `~/.local/share/applications/yaa.desktop` with your own path:
```ini
[Desktop Entry]
Type=Application
Name=yaa
Exec=/home/you/Applications/yaa-linux-x86_64.AppImage %U
Categories=Development;
StartupWMClass=yaa
```
On a system that blocks unprivileged user namespaces, such as stock Ubuntu 24.04, the AppImage runs without Chromium's sandbox. The deb keeps the sandbox on.

## Debian and Ubuntu
```sh
curl -LO https://github.com/tebben/yaa/releases/latest/download/yaa-linux-amd64.deb
sudo apt install ./yaa-linux-amd64.deb
```

## Fedora
```sh
sudo dnf install https://github.com/tebben/yaa/releases/latest/download/yaa-linux-x86_64.rpm
```

## macOS
Download [yaa-macos-arm64.dmg](https://github.com/tebben/yaa/releases/latest/download/yaa-macos-arm64.dmg), open it and drag yaa into Applications.

yaa is not signed with an Apple developer certificate, so macOS blocks its first start. Open it once, then go to System Settings, Privacy & Security, and choose Open Anyway beside the line about yaa. Or remove the quarantine flag yourself:
```sh
xattr -dr com.apple.quarantine /Applications/yaa.app
```
yaa cannot update itself on macOS: when a new release is out, the footer says so, and Download opens its page.

## Windows
Download and run [yaa-windows-x64.exe](https://github.com/tebben/yaa/releases/latest/download/yaa-windows-x64.exe). It installs yaa for you alone, without asking for an administrator.

The installer is not signed, so SmartScreen may say "Windows protected your PC". Choose More info, then Run anyway.

Terminals run PowerShell, or the shell the `SHELL` variable names. Worktree setup and teardown commands, tasks and workflow steps run in Git for Windows' bash, so the commands a project lists work on every system. A terminal's tab does not show the folder you moved to, and a terminal opens in the worktree's folder again after a restart; on macOS too.

## Updates
yaa looks for a new release after it starts and every four hours, and downloads it. The footer then offers "Restart to update"; an AppImage and a Windows install also update when you quit. A deb or rpm asks for your password. On macOS the footer says a release is out instead (see above). Turn the checks off in Settings, Updates, or check yourself with the "Check for updates" command.

## Check a download
Releases are not signed. Each lists SHA-256 checksums in `SHA256SUMS`, and GitHub holds a record that its workflow built each file:
```sh
gh attestation verify yaa-linux-x86_64.AppImage --repo tebben/yaa
```

## Where yaa keeps things
Settings, the database and logs are in `~/.config/yaa` (on macOS `~/Library/Application Support/yaa`, on Windows `%APPDATA%\yaa`); worktrees and the Claude Code adapter are in `~/.local/share/yaa`. Removing the app leaves both.
