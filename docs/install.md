# Installing yaa

yaa runs on x86-64 Linux with glibc 2.35 or later (Ubuntu 22.04 or newer, and current Fedora and Arch). Each [release](https://github.com/tebben/yaa/releases/latest) has an AppImage, a deb and an rpm.

You also need `git`, and the agent you want to use: [Claude Code](https://code.claude.com/docs) (`claude`), GitHub Copilot CLI (`copilot`), Antigravity CLI (`agy`) or Pi (`pi`), signed in. Claude chats need `npm` too: the first one downloads the Claude Code adapter, which yaa may not ship.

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

## Updates
yaa looks for a new release after it starts and every four hours, and downloads it. The footer then offers "Restart to update"; an AppImage also updates when you quit. A deb or rpm asks for your password. Turn the checks off in Settings, Updates, or check yourself with the "Check for updates" command.

## Check a download
Releases are not signed. Each lists SHA-256 checksums in `SHA256SUMS`, and GitHub holds a record that its workflow built each file:
```sh
gh attestation verify yaa-linux-x86_64.AppImage --repo tebben/yaa
```

## Where yaa keeps things
Settings, the database and logs are in `~/.config/yaa`; worktrees and the Claude Code adapter are in `~/.local/share/yaa`. Removing the app leaves both.
