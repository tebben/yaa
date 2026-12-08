// Checks that a pull request title or commits pushed directly to main follow
// Conventional Commits (docs/rules/commits.md).
import { execFileSync, spawnSync } from "node:child_process";

export const TYPES = [
	"feat",
	"fix",
	"perf",
	"revert",
	"docs",
	"refactor",
	"test",
	"build",
	"ci",
	"chore",
] as const;

const ZERO_SHA = "0".repeat(40);
const SCOPE = "[a-z0-9][a-z0-9_-]*(?:,[a-z0-9][a-z0-9_-]*)*";
const HEADER = new RegExp(
	`^(?:${TYPES.join("|")})(?:\\(${SCOPE}\\))?!?: \\S.*$`,
);

export const isConventionalTitle = (title: string): boolean =>
	HEADER.test(title);

const formatHelp = (): string =>
	[
		"Expected Conventional Commits format: <type>: <summary> or <type>(<scope>): <summary>",
		`Allowed types: ${TYPES.join(", ")}`,
		"See docs/rules/commits.md.",
	].join("\n");

const commitExists = (sha: string): boolean => {
	if (sha === ZERO_SHA) return false;
	const result = spawnSync("git", ["cat-file", "-e", `${sha}^{commit}`], {
		stdio: "ignore",
	});
	return result.status === 0;
};

const readMainPushCommits = (
	remoteSha: string,
	localSha: string,
): { sha: string; subject: string }[] => {
	const rangeArgs = commitExists(remoteSha)
		? [`${remoteSha}..${localSha}`]
		: [localSha, "--not", "--remotes"];
	const output = execFileSync(
		"git",
		["log", "--first-parent", "--format=%h%x09%s", ...rangeArgs],
		{ encoding: "utf8" },
	).trim();
	if (output === "") return [];
	return output.split("\n").map((line) => {
		const tab = line.indexOf("\t");
		return {
			sha: tab === -1 ? line : line.slice(0, tab),
			subject: tab === -1 ? "" : line.slice(tab + 1),
		};
	});
};

const fail = (lines: readonly string[]): never => {
	for (const line of lines) console.error(line);
	console.error("");
	console.error(formatHelp());
	process.exit(1);
};

if (import.meta.main) {
	const [mode, first, second] = process.argv.slice(2);
	if (mode === "--title" && first !== undefined) {
		if (!isConventionalTitle(first)) {
			fail([`Invalid title: ${first}`]);
		}
	} else if (mode === "--title-env" && first !== undefined) {
		const value = process.env[first];
		if (value === undefined || !isConventionalTitle(value)) {
			fail([`Invalid title (${first}): ${value ?? "<unset>"}`]);
		}
	} else if (
		mode === "--main-push" &&
		first !== undefined &&
		second !== undefined
	) {
		const invalid = readMainPushCommits(first, second).filter(
			(commit) => !isConventionalTitle(commit.subject),
		);
		if (invalid.length > 0) {
			fail([
				"Direct pushes to main require Conventional Commit titles:",
				...invalid.map((commit) => `  ${commit.sha} ${commit.subject}`),
			]);
		}
	} else {
		console.error(
			"Usage: node scripts/check-commit-msg.ts --title <text> | --title-env <VAR> | --main-push <remote_sha> <local_sha>",
		);
		process.exit(2);
	}
}
