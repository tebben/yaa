// The agent process core runs: `pi-acp`, the community ACP adapter that runs
// the user's `pi` in RPC mode. It is MIT licensed, so the plugin bundles the
// version package.json pins (docs/decisions/0125-pi-adapter-bundled.md).
// Importing it serves ACP on stdio.
import "pi-acp";
