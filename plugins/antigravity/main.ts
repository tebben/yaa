// The Antigravity CLI provider (docs/spec/05-agents-chat.md): the user's own
// `agy` CLI, which speaks ACP itself with `agy acp`. Sign-in is the CLI's own;
// yaa stores no credentials.
import type { PluginBackend } from "@yaa/plugin-api";
import { discover } from "./lib/discover.ts";
import { parseVersion } from "./lib/parse-cli.ts";
import { generations, parseUsageLog, steps } from "./lib/usage-log.ts";

// What an ACP session id looks like; it names the conversation's database.
const SESSION_ID = /^[\w-]+$/;

const MISSING =
	"Antigravity CLI was not found. Install it and make sure `agy` is on the PATH yaa starts with.";

export const activate: PluginBackend["activate"] = ({
	providers,
	programs,
	userFiles,
}) => {
	const installed = async () => {
		const path = await programs.find("agy");
		if (path === undefined) throw new Error(MISSING);
		return path;
	};

	providers.register("antigravity", {
		async detect() {
			const path = await programs.find("agy");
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
		// The CLI has no fast command that reports its sign-in. Signed out, it
		// refuses the session with ACP's auth_required, which core turns into
		// how to sign in.
		async authStatus() {
			return { state: "unknown" };
		},
		discover: (session) => discover(userFiles, session),
		// What each request of the conversation used, which the CLI keeps in a
		// database of its own (docs/decisions/0107-provider-reads-its-own-usage.md).
		// A conversation with no database has no requests.
		async usageLog({ session, after, until }) {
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
		async spawn() {
			return {
				run: "command",
				command: await installed(),
				args: ["acp"],
			};
		},
	});
};
