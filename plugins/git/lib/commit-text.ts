// How the graph words a commit's time and links to it.

const UNITS = [
	["y", 365 * 24 * 60],
	["mo", 30 * 24 * 60],
	["w", 7 * 24 * 60],
	["d", 24 * 60],
	["h", 60],
	["m", 1],
] as const;

// The age in the largest unit it has one of, such as `3d`.
export const age = (at: number, now: number): string => {
	const minutes = Math.floor((now - at) / 60_000);
	for (const [unit, size] of UNITS) {
		if (minutes >= size) return `${Math.floor(minutes / size)}${unit}`;
	}
	return "now";
};

const HOSTS: Record<string, { name: string; path: string }> = {
	"github.com": { name: "GitHub", path: "commit" },
	"gitlab.com": { name: "GitLab", path: "-/commit" },
	"bitbucket.org": { name: "Bitbucket", path: "commits" },
};

// The commit's page on the host the remote is on, for the hosts whose
// addresses are known; the remote's address as git takes it, over HTTPS or
// SSH.
export const commitPage = (
	remote: string,
	commit: string,
): { host: string; url: string } | undefined => {
	const found =
		/^(?:(?:https?|ssh|git):\/\/(?:[^@/]+@)?([^/:]+)(?::\d+)?\/|(?:[^@/:]+@)?([^/:]+):)(.+?)(?:\.git)?\/?$/.exec(
			remote,
		);
	const host = found?.[1] ?? found?.[2] ?? "";
	const known = Object.hasOwn(HOSTS, host) ? HOSTS[host] : undefined;
	const repository = found?.[3];
	return known === undefined || repository === undefined
		? undefined
		: {
				host: known.name,
				url: `https://${host}/${repository}/${known.path}/${commit}`,
			};
};
