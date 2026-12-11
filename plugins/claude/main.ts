// The Claude Code provider (docs/spec/05-agents-chat.md): the user's own
// `claude` CLI, run over ACP through the adapter in this plugin's agent
// module. Sign-in is the CLI's own; yaa stores no credentials.
import type { PluginBackend, ProviderMachine } from "@yaa/plugin-api";
import { discover } from "./lib/discover.ts";
import { parseAuthStatus, parseVersion } from "./lib/parse-cli.ts";
import { parseQuota, QUOTA_ARGS, QUOTA_REQUEST } from "./lib/quota.ts";
import { sessionMeta } from "./lib/session-meta.ts";

const MISSING =
	"Claude Code was not found. Install it and make sure `claude` is on the PATH yaa starts with.";

export const activate: PluginBackend["activate"] = ({ providers }) => {
	const installed = async ({ programs }: ProviderMachine) => {
		const path = await programs.find("claude");
		if (path === undefined) throw new Error(MISSING);
		return path;
	};

	providers.register("claude", {
		detect: ({ machine }) =>
			machine.programs.detect("claude", { parseVersion, missing: MISSING }),
		async authStatus({ machine }) {
			// Signed out exits with 1 and still prints the status.
			const { stdout } = await machine.programs.run(await installed(machine), [
				"auth",
				"status",
				"--json",
			]);
			return parseAuthStatus(stdout);
		},
		discover: (session) => discover(session.machine.userFiles, session),
		// Asks the CLI itself, which spends no tokens on it and with an API key
		// says it has no subscription.
		async quota({ machine: { programs } }) {
			const path = await programs.find("claude");
			if (path === undefined) return null;
			const { code, stdout, stderr } = await programs.run(path, QUOTA_ARGS, {
				input: QUOTA_REQUEST,
				timeoutMs: 20_000,
			});
			if (code !== 0) {
				throw new Error(
					stderr.trim() || `Claude Code ended with exit code ${code}`,
				);
			}
			return parseQuota(stdout);
		},
		async spawn({ off, machine }) {
			return {
				run: "module",
				// The adapter starts this CLI, not one of its own.
				env: { CLAUDE_CODE_EXECUTABLE: await installed(machine) },
				sessionMeta: sessionMeta(off),
			};
		},
	});
};
