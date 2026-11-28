# 0058 The Claude Code adapter is downloaded on first use

Status: decided, 2026-11-29. Supersedes the adapter point of `0032-agent-providers.md`.

Context: 0032 left open whether yaa may redistribute `@anthropic-ai/claude-agent-sdk`, which the adapter depends on and the `claude` plugin bundled. Its `LICENSE.md` reserves all rights and points to Anthropic's Commercial Terms; neither it nor those terms grant redistribution (read 2026-11-29, version 0.3.331; not legal advice). Excluding the SDK's platform binaries, as 0032 did, still shipped its JavaScript library.

Decision: yaa ships neither the SDK nor the adapter. The plugin's agent module downloads them on the first start into `$XDG_DATA_HOME/yaa/adapters/`, with `npm ci --omit=optional --ignore-scripts` from `plugins/claude/adapter/package-lock.json`, so the versions and their checksums are pinned and nothing downloaded runs at install time. Each lockfile gets its own folder, built aside and renamed into place. The user chose this over installing the adapter by hand and over bundling it.

Tried: the built agent module with an empty data folder downloaded 107 packages (75 MB on disk) and opened a session with Claude Code on `@agentclientprotocol/claude-agent-acp` 0.112.0.

Consequences: Claude chats need `npm` on the PATH and the network once per adapter version; the first start takes longer, and a slow download can pass the settings screen's 30 s limit for opening a session. To update the adapter, change the version in `plugins/claude/adapter/package.json` and run `npm install --package-lock-only --ignore-scripts` there.
