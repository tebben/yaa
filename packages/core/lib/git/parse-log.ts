import type { LogCommit, LogRef } from "@yaa/contracts/git";

export const LOG_FORMAT = "%H%x00%P%x00%an%x00%at%x00%D%x00%s";
const FIELDS = 6;

// A name in `%D` with `--decorate=full`. A remote's HEAD only points at
// another of its branches, and other refs, such as stashes, are not shown.
const parseRef = (decoration: string): LogRef[] => {
	const head = decoration.startsWith("HEAD -> ");
	const full = decoration.replace(/^HEAD -> |^tag: /, "");
	for (const [prefix, kind] of [
		["refs/heads/", "local"],
		["refs/remotes/", "remote"],
		["refs/tags/", "tag"],
	] as const) {
		if (!full.startsWith(prefix)) continue;
		if (kind === "remote" && full.endsWith("/HEAD")) return [];
		return [{ kind, name: full.slice(prefix.length), head }];
	}
	return [];
};

export type LogPlaces = {
	// The checked out commit.
	head: string | undefined;
	// The commits no remote has, and the ones no local branch has.
	unpushed: ReadonlySet<string>;
	unpulled: ReadonlySet<string>;
};

// Reads `git log -z --decorate=full --format=LOG_FORMAT`.
export const parseLog = (
	output: string,
	{ head, unpushed, unpulled }: LogPlaces,
): LogCommit[] => {
	const fields = output.split("\0");
	const commits: LogCommit[] = [];
	for (let at = 0; at + FIELDS <= fields.length; at += FIELDS) {
		const [
			hash = "",
			parents = "",
			author = "",
			time = "",
			refs = "",
			subject = "",
		] = fields.slice(at, at + FIELDS);
		commits.push({
			hash,
			parents: parents.split(" ").filter(Boolean),
			author,
			authoredAt: Number(time) * 1000,
			subject,
			refs: refs.split(", ").flatMap(parseRef),
			head: hash === head,
			place: unpushed.has(hash)
				? "local"
				: unpulled.has(hash)
					? "remote"
					: "shared",
		});
	}
	return commits;
};
