// The Antigravity CLI provider (docs/spec/05-agents-chat.md): the user's own
// `agy` CLI, which speaks ACP itself with `agy acp`. Sign-in is the CLI's own;
// yaa stores no credentials.
import type { PluginBackend } from "@yaa/plugin-api";
import { discover } from "./lib/discover.ts";
import { parseVersion } from "./lib/parse-cli.ts";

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
		async spawn() {
			return {
				run: "command",
				command: await installed(),
				args: ["acp"],
			};
		},
	});
};
