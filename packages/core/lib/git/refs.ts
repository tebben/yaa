import type { Repository } from "./repository.ts";

// The questions about refs and remotes that several parts of the service ask.

export const succeeds = (command: Promise<string>) =>
	command.then(
		() => true,
		() => false,
	);

// The trimmed output, or undefined when git finds nothing.
export const found = (command: Promise<string>) =>
	command.then(
		(out) => out.trim() || undefined,
		() => undefined,
	);

export const createRefs = ({ run }: Repository) => ({
	// The checked out branch; undefined on a detached HEAD.
	currentBranch: (dir: string) =>
		found(run(dir, ["symbolic-ref", "--quiet", "--short", "HEAD"])),
	exists: (dir: string, ref: string) =>
		succeeds(run(dir, ["rev-parse", "--verify", "--quiet", `${ref}^{commit}`])),
	// Whether every commit of `ancestor` is in `descendant`.
	contains: (dir: string, descendant: string, ancestor: string) =>
		succeeds(run(dir, ["merge-base", "--is-ancestor", ancestor, descendant])),
	// What the branch tracks, if that is there: the remote, the full ref on
	// it, and the local copy's short name.
	async tracked(dir: string, branch: string) {
		const [remote = "", ref = "", name = ""] = (
			await run(dir, [
				"for-each-ref",
				"--format=%(upstream:remotename)%00%(upstream:remoteref)%00%(upstream:short)",
				`refs/heads/${branch}`,
			])
		)
			.trim()
			.split("\0");
		if (remote === "" || !ref.startsWith("refs/heads/")) return undefined;
		const there = await found(
			run(dir, ["rev-parse", "--verify", "--quiet", `${branch}@{upstream}`]),
		);
		return there === undefined ? undefined : { remote, ref, name, hash: there };
	},
	// The remote a branch without an upstream goes to.
	async publishRemote(dir: string, branch: string | undefined) {
		const remotes = (await run(dir, ["remote"])).split("\n").filter(Boolean);
		const configured = async (key: string) =>
			found(run(dir, ["config", "--get", key]));
		const chosen =
			(branch && (await configured(`branch.${branch}.pushRemote`))) ??
			(await configured("remote.pushDefault"));
		if (chosen !== undefined && remotes.includes(chosen)) return chosen;
		return remotes.includes("origin") ? "origin" : remotes[0];
	},
});

export type Refs = ReturnType<typeof createRefs>;
