import type { AnnotationSource } from "@yaa/contracts/annotations";
import type {
	CommitDetails,
	CommitFile,
	GitLog,
	LogScope,
} from "@yaa/contracts/git";
import { parseCommitFiles } from "./parse-commit-files.ts";
import { LOG_FORMAT, parseLog } from "./parse-log.ts";
import { found, type Refs } from "./refs.ts";
import type { Repository } from "./repository.ts";

// How many commits on one side only are told apart, newest first.
const PLACED = 10_000;

// A repository's commits.
export type History = {
	// The latest commits in the scope, children before parents: all branches
	// and tags, or the checked out branch with its upstream and the default
	// branch.
	log(
		dir: string,
		scope: LogScope,
		limit: number,
		defaultBranch: string,
	): Promise<GitLog>;
	details(dir: string, commit: string): Promise<CommitDetails>;
	stashFiles(dir: string, stash: string): Promise<CommitFile[]>;
	// The commit whose text of `path` the `source` shows, when it is that
	// commit's and a remote branch has the commit, with that remote's name.
	pushedCommit(
		dir: string,
		path: string,
		source: AnnotationSource,
	): Promise<{ commit: string; remote: string } | null>;
};

export const createHistory = (repository: Repository, refs: Refs): History => {
	const { run, unborn } = repository;
	const lines = async (dir: string, args: string[]) =>
		(await run(dir, args)).split("\n").filter(Boolean);

	// What `commit` changed against `parent`, or what it holds without one.
	const files = async (
		dir: string,
		commit: string,
		parent: string | null,
	): Promise<CommitFile[]> =>
		parseCommitFiles(
			await run(dir, [
				"diff-tree",
				"-r",
				"-z",
				"-M",
				"--root",
				"--no-commit-id",
				"--raw",
				"--numstat",
				...(parent === null ? [commit] : [parent, commit]),
				"--",
			]),
		).map((file) => ({ ...file, commit, parent }));

	const parents = async (dir: string, commit: string) =>
		(await run(dir, ["rev-list", "--parents", "--max-count=1", commit, "--"]))
			.trim()
			.split(" ")
			.slice(1);

	const scopeRefs = async (
		dir: string,
		scope: LogScope,
		defaultBranch: string,
	) => {
		if (scope === "all") return ["HEAD", "--branches", "--remotes", "--tags"];
		const branch = await refs.currentBranch(dir);
		const remote = await refs.publishRemote(dir, branch);
		const upstream =
			branch === undefined
				? undefined
				: (await refs.tracked(dir, branch))?.hash;
		const candidates = [
			`refs/heads/${defaultBranch}`,
			...(remote === undefined
				? []
				: [`refs/remotes/${remote}/${defaultBranch}`]),
		];
		const there = await Promise.all(
			candidates.map((ref) => refs.exists(dir, ref)),
		);
		return [
			"HEAD",
			...(upstream === undefined ? [] : [upstream]),
			...candidates.filter((_, at) => there[at]),
		];
	};

	return {
		async log(dir, scope, limit, defaultBranch) {
			if (await unborn(dir)) return { commits: [], more: false };
			const from = await scopeRefs(dir, scope, defaultBranch);
			const apart = async (not: string[]) =>
				new Set(
					await lines(dir, [
						"rev-list",
						`--max-count=${PLACED}`,
						...from,
						"--not",
						...not,
						"--",
					]),
				);
			const remotes = await lines(dir, ["remote"]);
			// Without a remote there is nowhere to push to.
			const [unpushed, unpulled] =
				remotes.length === 0
					? [new Set<string>(), new Set<string>()]
					: await Promise.all([
							apart(["--remotes"]),
							apart(["HEAD", "--branches"]),
						]);
			const commits = parseLog(
				await run(dir, [
					"log",
					"--date-order",
					"--decorate=full",
					"--no-show-signature",
					"-z",
					`--format=${LOG_FORMAT}`,
					// One more than asked for says whether there are more.
					`--max-count=${limit + 1}`,
					...from,
					"--",
				]),
				{
					head: await found(run(dir, ["rev-parse", "HEAD"])),
					unpushed,
					unpulled,
				},
			);
			return {
				commits: commits.slice(0, limit),
				more: commits.length > limit,
			};
		},
		async details(dir, commit) {
			const [committer = "", time = "", body = ""] = (
				await run(dir, [
					"log",
					"--max-count=1",
					"--no-show-signature",
					"--format=%cn%x00%ct%x00%b",
					commit,
					"--",
				])
			).split("\0");
			const remote = await refs.publishRemote(
				dir,
				await refs.currentBranch(dir),
			);
			return {
				committer,
				committedAt: Number(time) * 1000,
				body: body.trim(),
				files: await files(
					dir,
					commit,
					(await parents(dir, commit))[0] ?? null,
				),
				remoteUrl:
					remote === undefined
						? null
						: ((await found(run(dir, ["remote", "get-url", remote]))) ?? null),
				pushed:
					remote !== undefined &&
					(
						await lines(dir, [
							"rev-list",
							"--max-count=1",
							commit,
							"--not",
							"--remotes",
							"--",
						])
					).length === 0,
			};
		},
		// A stash commits the checkout against the commit it was made on, and
		// the untracked files in a third parent of their own.
		async stashFiles(dir, stash) {
			const [base, , untracked] = await parents(dir, stash);
			if (base === undefined) throw new Error("That is not a stash");
			return [
				...(await files(dir, stash, base)),
				...(untracked === undefined ? [] : await files(dir, untracked, null)),
			];
		},
		async pushedCommit(dir, path, source) {
			const commit =
				typeof source === "object"
					? source.commit
					: await found(run(dir, ["rev-parse", "--verify", "--quiet", "HEAD"]));
			if (commit === undefined) return null;
			// The worktree's or the index's text is the commit's only while it
			// is unchanged against it.
			if (source === "worktree" || source === "index") {
				const [kept, changed] = await Promise.all([
					lines(dir, ["ls-tree", "--name-only", commit, "--", path]),
					lines(dir, [
						"diff",
						...(source === "index" ? ["--cached"] : []),
						"--name-only",
						commit,
						"--",
						path,
					]),
				]);
				if (kept.length === 0 || changed.length > 0) return null;
			}
			const [ref] = await lines(dir, [
				"branch",
				"--remotes",
				"--contains",
				commit,
				"--format=%(refname)",
			]);
			const remote = /^refs\/remotes\/([^/]+)\//.exec(ref ?? "")?.[1];
			return remote === undefined ? null : { commit, remote };
		},
	};
};
