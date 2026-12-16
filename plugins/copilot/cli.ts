// Reading what the `copilot` CLI prints about itself and keeps of a session,
// and the settings that leave skills out of one session.
export { parseDiscovery } from "./lib/discovery.ts";
export { parseVersion } from "./lib/parse-cli.ts";
export { overlaySettings, parseJsonc } from "./lib/skills-overlay.ts";
export { parseUsageLog } from "./lib/usage-log.ts";
