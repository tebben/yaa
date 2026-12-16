// The GitHub Copilot provider (docs/spec/05-agents-chat.md): the user's own
// `copilot` CLI, which speaks ACP itself with `--acp`. Sign-in is the CLI's
// own; yaa stores no credentials.
import type { PluginBackend, ProviderMachine } from "@yaa/plugin-api";
import { parseDiscovery } from "./lib/discovery.ts";
import { parseVersion } from "./lib/parse-cli.ts";
import { parseUsageLog } from "./lib/usage-log.ts";

const MISSING =
	"GitHub Copilot CLI was not found. Install it and make sure `copilot` is on the PATH yaa starts with.";

// What an ACP session id looks like; it names a folder in the CLI's state.
const SESSION_ID = /^[\w-]+$/;

export const activate: PluginBackend["activate"] = ({ providers }) => {
	const installed = async ({ programs }: ProviderMachine) => {
		const path = await programs.find("copilot");
		if (path === undefined) throw new Error(MISSING);
		return path;
	};
	// What `copilot <kind> list` finds for a session in the folder.
	const list = async (
		machine: ProviderMachine,
		cwd: string,
		kind: "mcp" | "skill",
	) => {
		const { code, stdout, stderr } = await machine.programs.run(
			await installed(machine),
			["-C", cwd, kind, "list", "--json"],
		);
		if (code !== 0) {
			throw new Error(`\`copilot ${kind} list\` failed: ${stderr || stdout}`);
		}
		return stdout;
	};

	providers.register("copilot", {
		detect: ({ machine }) =>
			machine.programs.detect("copilot", { parseVersion, missing: MISSING }),
		// The CLI has no command that reports its sign-in, and asking the agent
		// takes seconds. Signed out, it refuses the session with ACP's
		// auth_required, which core turns into how to sign in
		// (docs/decisions/0039-copilot-sign-in-state.md).
		async authStatus() {
			return { state: "unknown" };
		},
		async discover({ cwd, machine }) {
			const [mcpServers, skills] = await Promise.all([
				list(machine, cwd, "mcp"),
				list(machine, cwd, "skill"),
			]);
			return parseDiscovery({ mcpServers, skills });
		},
		// What each request of the session used, which the CLI writes to its own
		// state as it goes (docs/decisions/0107-provider-reads-its-own-usage.md).
		// A session with no record, such as one the user deleted, has no requests.
		async usageLog({ session, after, until, machine }) {
			if (!SESSION_ID.test(session)) {
				throw new Error(`${session} is not a Copilot session id`);
			}
			const text = await machine.userFiles.read(
				`~/.copilot/session-state/${session}/events.jsonl`,
			);
			return text === undefined ? [] : parseUsageLog(text, after, until);
		},
		// Servers are left out with a flag. Skills need a settings file, so a
		// session that leaves some out runs through the agent module, in a
		// Copilot folder of its own
		// (docs/decisions/0040-switching-mcp-servers-and-skills.md).
		async spawn({ off, machine }) {
			const command = await installed(machine);
			const args = [
				"--acp",
				...off.mcpServers.flatMap((name) => ["--disable-mcp-server", name]),
			];
			if (off.skills.length === 0) return { run: "command", command, args };
			return {
				run: "module",
				env: {
					YAA_COPILOT_COMMAND: command,
					YAA_COPILOT_ARGS: JSON.stringify(args),
					YAA_COPILOT_SKILLS_OFF: JSON.stringify(off.skills),
				},
			};
		},
	});
};
