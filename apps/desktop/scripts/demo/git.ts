// Git for making the demo repository: one author at a time, commits dated in
// the past, and none of the machine's git config, whose hooks or signing
// would get in the way.
import { execFileSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const DAY = 24 * 60 * 60;

export const git = (dir: string, args: readonly string[], daysAgo = 0) => {
	const date = `${Math.floor(Date.now() / 1000 - daysAgo * DAY)} +0000`;
	return execFileSync("git", ["-C", dir, ...args], {
		encoding: "utf8",
		stdio: ["ignore", "pipe", "pipe"],
		env: {
			...process.env,
			GIT_CONFIG_GLOBAL: "/dev/null",
			GIT_CONFIG_NOSYSTEM: "1",
			GIT_AUTHOR_DATE: date,
			GIT_COMMITTER_DATE: date,
		},
	});
};

// Who commits in the checkout, which its worktrees share; what is committed
// there later, from the app too, is theirs as well.
export const author = (dir: string, name: string, email: string) => {
	for (const [key, value] of [
		["user.name", name],
		["user.email", email],
		["commit.gpgsign", "false"],
		["tag.gpgsign", "false"],
	] as const) {
		git(dir, ["config", key, value]);
	}
};

// Commits everything in the checkout.
export const commit = (dir: string, message: string, daysAgo: number) => {
	git(dir, ["add", "--all"]);
	git(dir, ["commit", "--quiet", "--message", message], daysAgo);
};

// Replaces text that has to be there, so a changed demo file fails here
// rather than quietly leaving the scenario without its change.
export const edit = async (
	dir: string,
	path: string,
	from: string,
	to: string,
) => {
	const file = join(dir, path);
	const text = await readFile(file, "utf8");
	if (!text.includes(from)) {
		throw new Error(`The demo's ${path} no longer has: ${from}`);
	}
	await writeFile(file, text.replace(from, to));
};
