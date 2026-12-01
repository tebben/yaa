import type { RepoTarget } from "@yaa/contracts/source-control";

const SCP_REMOTE = /^(?:[^@/:]+@)?([A-Za-z0-9.-]+):([^/\\].*)$/;
const REMOTE_SCHEMES = new Set(["http:", "https:", "ssh:", "git:"]);

const toTarget = (
	host: string,
	rawPath: string,
	remoteUrl: string,
): RepoTarget | undefined => {
	const cleanPath = rawPath
		.replace(/^\/+/, "")
		.replace(/\/+$/, "")
		.replace(/\.git$/, "");
	const segments = cleanPath.split("/").filter(Boolean);
	const name = segments.at(-1);
	if (segments.length < 2 || name === undefined) return undefined;
	return {
		host: host.toLowerCase(),
		owner: segments.slice(0, -1).join("/"),
		name,
		fullPath: segments.join("/"),
		remoteUrl,
	};
};

// Parses an HTTPS, ssh:// or SCP-like git remote URL into host, owner, name
// and full path (including nested GitLab subgroups). Local filesystem paths
// return undefined.
export const parseRemoteUrl = (rawUrl: string): RepoTarget | undefined => {
	const trimmed = rawUrl.trim();
	if (trimmed === "" || trimmed.startsWith("/") || trimmed.startsWith(".")) {
		return undefined;
	}
	if (trimmed.includes("://")) {
		let parsed: URL;
		try {
			parsed = new URL(trimmed);
		} catch {
			return undefined;
		}
		if (!REMOTE_SCHEMES.has(parsed.protocol) || parsed.hostname === "") {
			return undefined;
		}
		return toTarget(parsed.hostname, parsed.pathname, trimmed);
	}
	const match = SCP_REMOTE.exec(trimmed);
	if (match === null) return undefined;
	const [, host, path] = match;
	if (host === undefined || path === undefined) return undefined;
	return toTarget(host, path, trimmed);
};

// Matches a parsed remote's host against GitHub, GitLab and any custom/self-
// hosted hosts reported by `gh auth status` and `glab auth status`.
export const matchSourceControlConnector = (
	remote: RepoTarget,
	knownHosts: { github: readonly string[]; gitlab: readonly string[] },
): "github" | "gitlab" | undefined => {
	const host = remote.host.toLowerCase();
	if (
		host === "github.com" ||
		knownHosts.github.some((known) => known.toLowerCase() === host)
	) {
		return "github";
	}
	if (
		host === "gitlab.com" ||
		knownHosts.gitlab.some((known) => known.toLowerCase() === host)
	) {
		return "gitlab";
	}
	return undefined;
};
