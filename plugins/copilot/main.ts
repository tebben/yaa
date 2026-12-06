// The GitHub Copilot provider (docs/spec/05-agents-chat.md): the user's own
// `copilot` CLI, which speaks ACP itself with `--acp`. Sign-in is the CLI's
// own; yaa stores no credentials.
import type { PluginBackend } from "@yaa/plugin-api";
import { parseDiscovery } from "./lib/discovery.ts";
import { parseVersion } from "./lib/parse-cli.ts";
import { parseUsageLog } from "./lib/usage-log.ts";

const MISSING =
	"GitHub Copilot CLI was not found. Install it and make sure `copilot` is on the PATH yaa starts with.";

// What an ACP session id looks like; it names a folder in the CLI's state.
const SESSION_ID = /^[\w-]+$/;

export const activate: PluginBackend["activate"] = ({
	providers,
	programs,
	userFiles,
}) => {
	const installed = async () => {
		const path = await programs.find("copilot");
		if (path === undefined) throw new Error(MISSING);
		return path;
	};
	// What `copilot <kind> list` finds for a session in the folder.
	const list = async (cwd: string, kind: "mcp" | "skill") => {
		const { code, stdout, stderr } = await programs.run(await installed(), [
			"-C",
			cwd,
			kind,
			"list",
			"--json",
		]);
		if (code !== 0) {
			throw new Error(`\`copilot ${kind} list\` failed: ${stderr || stdout}`);
		}
		return stdout;
	};

	providers.register("copilot", {
		async detect() {
			const path = await programs.find("copilot");
			if (path === undefined) return { installed: false, problem: MISSING };
			const { code, stdout, stderr } = await programs.run(path, ["--version"]);
			const version = parseVersion(stdout);
			return code === 0 && version !== undefined
				? { installed: true, version }
				: {
						installed: false,
						problem: `\`${path} --version\` failed: ${stderr || stdout}`,
					};
		},
		// The CLI has no command that reports its sign-in, and asking the agent
		// takes seconds. Signed out, it refuses the session with ACP's
		// auth_required, which core turns into how to sign in
		// (docs/decisions/0039-copilot-sign-in-state.md).
		async authStatus() {
			return { state: "unknown" };
		},
		async discover({ cwd }) {
			const [mcpServers, skills] = await Promise.all([
				list(cwd, "mcp"),
				list(cwd, "skill"),
			]);
			return parseDiscovery({ mcpServers, skills });
		},
		// What each request of the session used, which the CLI writes to its own
		// state as it goes (docs/decisions/0107-provider-reads-its-own-usage.md).
		// A session with no record, such as one the user deleted, has no requests.
		async usageLog({ session, after, until }) {
			if (!SESSION_ID.test(session)) {
				throw new Error(`${session} is not a Copilot session id`);
			}
			const text = await userFiles.read(
				`~/.copilot/session-state/${session}/events.jsonl`,
			);
			return text === undefined ? [] : parseUsageLog(text, after, until);
		},
		// It takes no list of skills to leave out
		// (docs/decisions/0040-switching-mcp-servers-and-skills.md).
		async spawn({ off }) {
			return {
				run: "command",
				command: await installed(),
				args: [
					"--acp",
					...off.mcpServers.flatMap((name) => ["--disable-mcp-server", name]),
				],
			};
		},
	});
};
