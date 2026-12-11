// The Antigravity CLI provider (docs/spec/05-agents-chat.md): the user's own
// `agy` CLI, which speaks ACP itself with `agy acp`. Sign-in is the CLI's own;
// yaa stores no credentials.
import type { PluginBackend, ProviderMachine } from "@yaa/plugin-api";
import { discover } from "./lib/discover.ts";
import { parseVersion } from "./lib/parse-cli.ts";
import { parseQuota } from "./lib/quota.ts";
import { generations, parseUsageLog, steps } from "./lib/usage-log.ts";

// What an ACP session id looks like; it names the conversation's database.
const SESSION_ID = /^[\w-]+$/;

const MISSING =
	"Antigravity CLI was not found. Install it and make sure `agy` is on the PATH yaa starts with.";

export const activate: PluginBackend["activate"] = ({ providers }) => {
	const installed = async ({ programs }: ProviderMachine) => {
		const path = await programs.find("agy");
		if (path === undefined) throw new Error(MISSING);
		return path;
	};

	providers.register("antigravity", {
		detect: ({ machine }) =>
			machine.programs.detect("agy", { parseVersion, missing: MISSING }),
		// The CLI has no fast command that reports its sign-in. Signed out, it
		// refuses the session with ACP's auth_required, which core turns into
		// how to sign in.
		async authStatus() {
			return { state: "unknown" };
		},
		discover: (session) => discover(session.machine.userFiles, session),
		async quota({ machine: { programs } }) {
			const path = await programs.find("agy");
			if (path === undefined) return null;
			const { stdout } = await programs.run(path, ["usage", "--json"], {
				timeoutMs: 20_000,
			});
			return parseQuota(stdout);
		},
		// What each request of the conversation used, which the CLI keeps in a
		// database of its own (docs/decisions/0107-provider-reads-its-own-usage.md).
		// A conversation with no database has no requests.
		async usageLog({ session, after, until, machine: { userFiles } }) {
			if (!SESSION_ID.test(session)) {
				throw new Error(`${session} is not an Antigravity session id`);
			}
			const path = `~/.gemini/antigravity-cli/conversations/${session}.db`;
			const stepRows = await userFiles.query(
				path,
				"SELECT metadata FROM steps WHERE metadata IS NOT NULL",
			);
			if (stepRows === undefined) return [];
			const generationRows = await userFiles.query(
				path,
				"SELECT data FROM gen_metadata WHERE data IS NOT NULL",
			);
			return parseUsageLog(
				{
					steps: steps.parse(stepRows).map(({ metadata }) => metadata),
					generations: generations
						.parse(generationRows)
						.map(({ data }) => data),
				},
				after,
				until,
			);
		},
		async spawn({ machine }) {
			return {
				run: "command",
				command: await installed(machine),
				args: ["acp"],
			};
		},
	});
};
