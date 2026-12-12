// The Pi provider (docs/spec/05-agents-chat.md): the user's own `pi`, run over
// ACP through `pi-acp` in this plugin's agent module. Sign-in is Pi's own; yaa
// stores no credentials.
import type { PluginBackend, ProviderMachine } from "@yaa/plugin-api";
import {
	COMMANDS_REQUEST,
	parseMcpServers,
	parseSkills,
	switchOffArgs,
	toDiscovery,
} from "./lib/discovery.ts";
import { parseModelList, parseVersion } from "./lib/parse-cli.ts";
import { parseUsageLog, SESSION_MAP, sessionFileOf } from "./lib/usage-log.ts";

const MISSING =
	"Pi was not found. Install it and make sure `pi` is on the PATH yaa starts with.";

export const activate: PluginBackend["activate"] = ({ providers }) => {
	const installed = async ({ programs }: ProviderMachine) => {
		const path = await programs.find("pi");
		if (path === undefined) throw new Error(MISSING);
		return path;
	};
	// The MCP servers pi's configuration names for the folder. It connects
	// each to list it and ends with 1 when one fails to, which the list says.
	const listMcpServers = async (machine: ProviderMachine, cwd: string) => {
		const { stdout, stderr } = await machine.programs.run(
			await installed(machine),
			["mcp", "list", "--json"],
			{ cwd, timeoutMs: 30_000 },
		);
		if (stdout.trim() === "") {
			throw new Error(`\`pi mcp list\` failed: ${stderr}`);
		}
		return parseMcpServers(stdout);
	};
	// The skills pi loads in the folder, as its RPC mode lists them.
	const listSkills = async (machine: ProviderMachine, cwd: string) => {
		const { stdout, stderr } = await machine.programs.run(
			await installed(machine),
			["--mode", "rpc", "--no-session", "--offline"],
			{ cwd, input: COMMANDS_REQUEST, timeoutMs: 20_000 },
		);
		if (stdout.trim() === "") {
			throw new Error(`pi did not list its skills: ${stderr}`);
		}
		return parseSkills(stdout);
	};

	providers.register("pi", {
		detect: ({ machine }) =>
			machine.programs.detect("pi", { parseVersion, missing: MISSING }),
		// Pi signs in to each model provider on its own; with none it has no
		// models, and `pi-acp` refuses the session with ACP's auth_required.
		async authStatus({ machine }) {
			const { code, stdout, stderr } = await machine.programs.run(
				await installed(machine),
				["--list-models", "--offline"],
				{ timeoutMs: 20_000 },
			);
			if (code !== 0) {
				throw new Error(`\`pi --list-models\` failed: ${stderr || stdout}`);
			}
			return parseModelList(stdout);
		},
		// What each request of the session used, which pi writes to its session
		// file as it goes (docs/decisions/0107-provider-reads-its-own-usage.md).
		// A session with no file, such as one the user deleted, has no requests.
		async usageLog({ session, after, until, machine: { userFiles } }) {
			const map = await userFiles.read(SESSION_MAP);
			const file = map === undefined ? undefined : sessionFileOf(map, session);
			const text = file === undefined ? undefined : await userFiles.read(file);
			return text === undefined ? [] : parseUsageLog(text, after, until);
		},
		async discover({ cwd, machine }) {
			const [mcpServers, found] = await Promise.all([
				listMcpServers(machine, cwd),
				listSkills(machine, cwd),
			]);
			return toDiscovery(mcpServers, found);
		},
		async spawn({ cwd, off, machine }) {
			const found =
				off.skills.length === 0 ? [] : await listSkills(machine, cwd);
			return {
				run: "module",
				env: {
					// The adapter starts this pi, not the first on its PATH.
					PI_ACP_PI_COMMAND: await installed(machine),
					// Arguments the adapter adds to each pi it starts (yaa's patch of
					// pi-acp, docs/decisions/0125-pi-adapter-bundled.md).
					PI_ACP_PI_ARGS: JSON.stringify(switchOffArgs(off, found)),
					// Else each session asks npm for a newer pi and says so in the
					// chat; the settings screen shows the version.
					PI_SKIP_VERSION_CHECK: "1",
				},
			};
		},
	});
};
