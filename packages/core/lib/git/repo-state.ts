import type { RepoState } from "@yaa/contracts/git";
import { type OperationState, readOperation } from "./operation.ts";
import { found, type Refs } from "./refs.ts";
import type { Repository } from "./repository.ts";

// Everything about a checkout but the task core runs in it, which the sync
// part adds.
export type CheckoutState = Omit<RepoState, "task">;

export const createRepoState = (repository: Repository, refs: Refs) => {
	const { run, machineAt } = repository;

	const modified = async (dir: string, path: string) => {
		const found = await machineAt(dir).files.stat(path);
		return found === undefined ? null : Math.round(found.mtimeMs);
	};

	// The name a commit goes by: a branch at it, or its short hash.
	const nameOf = async (dir: string, hash: string, preferred: string) => {
		const branches = (
			await run(dir, [
				"for-each-ref",
				`--points-at=${hash}`,
				"--format=%(refname:short)",
				"refs/heads",
				"refs/remotes",
			])
		)
			.split("\n")
			.filter((name) => name !== "" && !name.endsWith("/HEAD"));
		return (
			branches.find((name) => name === preferred) ??
			branches.find((name) => name.endsWith(`/${preferred}`)) ??
			branches[0] ??
			hash.slice(0, 7)
		);
	};

	const sides = async (
		dir: string,
		state: OperationState | undefined,
		branch: string | undefined,
		defaultBranch: string,
	): Promise<RepoState["sides"]> => {
		const current = branch ?? "HEAD";
		// Without an operation, only applying a stash leaves conflicts.
		if (state === undefined) return { current, incoming: "stash" };
		const { operation, other, moving } = state;
		const name =
			other === undefined
				? "?"
				: operation.kind === "rebase" || operation.kind === "merge"
					? await nameOf(dir, other, defaultBranch)
					: other.slice(0, 7);
		// A rebase checks out what it builds on and applies the branch's own
		// commits to it, so the branch is the incoming side.
		return operation.kind === "rebase"
			? { current: name, incoming: moving ?? "HEAD" }
			: { current, incoming: name };
	};

	// The default branch to update from: the local one or the remote's,
	// whichever holds the other, and the remote's when they have parted.
	const base = async (
		dir: string,
		defaultBranch: string,
		remote: string | undefined,
	): Promise<RepoState["base"]> => {
		const local = `refs/heads/${defaultBranch}`;
		const upstream = `refs/remotes/${remote}/${defaultBranch}`;
		const [hasLocal, hasUpstream] = await Promise.all([
			refs.exists(dir, local),
			remote === undefined ? false : refs.exists(dir, upstream),
		]);
		if (!hasLocal && !hasUpstream) return null;
		const useLocal =
			!hasUpstream || (hasLocal && (await refs.contains(dir, local, upstream)));
		const counts = await run(dir, [
			"rev-list",
			"--left-right",
			"--count",
			`HEAD...${useLocal ? local : upstream}`,
		]);
		const [ahead = 0, behind = 0] = counts.trim().split(/\s+/).map(Number);
		return {
			name: useLocal ? defaultBranch : `${remote}/${defaultBranch}`,
			behind,
			ahead,
		};
	};

	const upstream = async (
		dir: string,
		branch: string,
	): Promise<RepoState["upstream"]> => {
		const tracked = await refs.tracked(dir, branch);
		if (tracked === undefined) return null;
		const counts = await run(dir, [
			"rev-list",
			"--left-right",
			"--count",
			`refs/heads/${branch}...${tracked.hash}`,
		]);
		const [ahead = 0, behind = 0] = counts.trim().split(/\s+/).map(Number);
		// The reflog has every commit the branch was at.
		const rewritten =
			ahead > 0 &&
			behind > 0 &&
			(
				await run(dir, [
					"log",
					"--walk-reflogs",
					"--format=%H",
					`refs/heads/${branch}`,
					"--",
				])
			)
				.split("\n")
				.includes(tracked.hash);
		return { name: tracked.name, ahead, behind, rewritten };
	};

	return async (dir: string, defaultBranch: string): Promise<CheckoutState> => {
		const gitDir = (await run(dir, ["rev-parse", "--absolute-git-dir"])).trim();
		const [current, operation, unborn] = await Promise.all([
			refs.currentBranch(dir),
			readOperation(repository, dir, gitDir),
			repository.unborn(dir),
		]);
		// A rebase detaches HEAD while it works on the branch.
		const branch = current ?? operation?.moving;
		const publishRemote = await refs.publishRemote(dir, branch);
		const fetchedFrom = await found(
			run(dir, [
				"rev-parse",
				"--path-format=absolute",
				"--git-path",
				"FETCH_HEAD",
			]),
		);
		return {
			branch: branch ?? null,
			operation: operation?.operation ?? null,
			sides: await sides(dir, operation, current, defaultBranch),
			upstream:
				branch === undefined || unborn ? null : await upstream(dir, branch),
			publishRemote: publishRemote ?? null,
			defaultBranch,
			base:
				unborn || branch === defaultBranch
					? null
					: await base(dir, defaultBranch, publishRemote),
			fetchedAt:
				fetchedFrom === undefined ? null : await modified(dir, fetchedFrom),
		};
	};
};
