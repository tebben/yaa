import type { GitStash } from "@yaa/contracts/git";

// Reads `git stash list -z --format=%H%x00%ct%x00%gs`. Git's subject names
// the branch, as `On <branch>: <message>`, or `WIP on <branch>: <commit>`
// for a stash without a message.
export const parseStashes = (output: string): GitStash[] => {
	const fields = output.split("\0");
	const stashes: GitStash[] = [];
	for (let at = 0; at + 2 < fields.length; at += 3) {
		const [hash = "", time = "", subject = ""] = fields.slice(at, at + 3);
		const named = /^(?:WIP on|On) (.+?): (.*)$/.exec(subject);
		const branch = named?.[1];
		stashes.push({
			hash,
			at: Number(time) * 1000,
			branch: branch === undefined || branch === "(no branch)" ? null : branch,
			message: named?.[2] ?? subject,
		});
	}
	return stashes;
};
