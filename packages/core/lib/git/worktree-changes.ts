import { createHash } from "node:crypto";
import type {
	FileContent,
	GitAction,
	GitChange,
	GitRevision,
	GitSection,
} from "@yaa/contracts/worktree-files";
import { removePath } from "../files/file-operations.ts";
import { parseChanges } from "./parse-changes.ts";
import type { Repository } from "./repository.ts";
import { runGitBytes } from "./run-git.ts";

// A checkout's uncommitted changes: reading them, staging and committing.
export type WorktreeChanges = {
	// The files with uncommitted changes, each untracked one by itself.
	changes(dir: string): Promise<GitChange[]>;
	read(dir: string, source: GitRevision, path: string): Promise<FileContent>;
	change(
		dir: string,
		action: GitAction,
		section: GitSection,
		paths: readonly string[],
	): Promise<void>;
	commit(dir: string, message: string): Promise<void>;
	// The changes of a section as a patch, untracked files left out.
	diff(dir: string, section: GitSection): Promise<string>;
};

export const createWorktreeChanges = ({
	run,
	indexes,
	unborn,
	exclusive,
}: Repository): WorktreeChanges => {
	const changes = async (dir: string) =>
		parseChanges(
			await run(dir, [
				"--no-optional-locks",
				"status",
				"--porcelain=v2",
				"-z",
				"--untracked-files=all",
			]),
		);

	return {
		changes,
		async read(dir, source, path) {
			if (
				path
					.split("/")
					.some((part) => ["", ".", "..", ".git"].includes(part.toLowerCase()))
			)
				throw new Error(`Not a path in the worktree: ${path}`);
			if (source === "head" && (await unborn(dir))) return { kind: "missing" };
			// The tree to look the path up in, or else the index.
			const tree =
				typeof source === "object"
					? source.commit
					: source === "head"
						? "HEAD"
						: undefined;
			const output = await run(dir, [
				"--literal-pathspecs",
				...(tree === undefined
					? ["ls-files", "--stage", "-z", "--", path]
					: ["ls-tree", "-z", tree, "--", path]),
			]);
			const entries = output
				.split("\0")
				.filter((item) => item.slice(item.indexOf("\t") + 1) === path)
				.map((item) => (item.split("\t")[0] ?? "").split(" "));
			// A tree entry is `mode type hash`, an index one `mode hash stage`.
			const stage =
				source === "base"
					? "1"
					: source === "current"
						? "2"
						: source === "incoming"
							? "3"
							: "0";
			const entry =
				tree === undefined
					? entries.find((fields) => fields[2] === stage)
					: entries[0];
			if (source === "index" && entry === undefined && entries.length > 0) {
				throw new Error(`Cannot read conflicted file ${path}`);
			}
			const hash = tree === undefined ? entry?.[1] : entry?.[2];
			if (hash === undefined) return { kind: "missing" };
			const size = Number((await run(dir, ["cat-file", "-s", hash])).trim());
			if (size > 10 * 1024 * 1024) return { kind: "tooLarge" };
			const bytes = await runGitBytes(dir, ["cat-file", "blob", hash]);
			if (bytes.includes(0)) return { kind: "binary" };
			try {
				const text = new TextDecoder("utf-8", {
					fatal: true,
					ignoreBOM: true,
				}).decode(bytes);
				return {
					kind: "text",
					text,
					version: createHash("sha256").update(bytes).digest("hex"),
				};
			} catch {
				return { kind: "binary" };
			}
		},
		change: (dir, action, section, paths) =>
			indexes.run(dir, async () => {
				if (
					(action === "stage" && section !== "unstaged") ||
					(action === "unstage" && section !== "staged")
				)
					throw new Error("That action does not apply to this section");
				const requested = new Set(paths);
				const selected = (await changes(dir)).filter(
					(change) => requested.has(change.path) && change[section] !== null,
				);
				if (selected.length !== requested.size || requested.size === 0) {
					throw new Error("The changes have changed; refresh and try again");
				}
				if (selected.some((change) => change[section] === "unmerged")) {
					throw new Error("Resolve conflicts before changing these files");
				}
				const names = [
					...new Set(
						selected.flatMap(({ path, originalPath, unstaged }) =>
							originalPath === undefined ||
							(action === "stage" && unstaged !== "renamed")
								? [path]
								: [path, originalPath],
						),
					),
				];
				const git = (args: string[], input?: string) =>
					run(dir, ["--literal-pathspecs", ...args], input);
				if (action === "stage") {
					await git(["add", "-A", "--", ...names]);
				} else if (action === "unstage") {
					if (await unborn(dir)) {
						await git([
							"rm",
							"-r",
							"--cached",
							"--ignore-unmatch",
							"--",
							...names,
						]);
					} else {
						await git(["reset", "-q", "HEAD", "--", ...names]);
					}
				} else if (section === "staged") {
					const patch = await git([
						"diff",
						"--cached",
						"--binary",
						"--no-ext-diff",
						"--",
						...names,
					]);
					if (patch === "") throw new Error("No staged changes to discard");
					if (selected.every((item) => item.unstaged === null)) {
						await git(["apply", "--reverse", "--index", "-"], patch);
					} else {
						await git(["apply", "--reverse", "--check", "-"], patch);
						await git(
							["apply", "--reverse", "--cached", "--check", "-"],
							patch,
						);
						await git(["apply", "--reverse", "-"], patch);
						try {
							await git(["apply", "--reverse", "--cached", "-"], patch);
						} catch (error) {
							try {
								await git(["apply", "-"], patch);
							} catch (rollback) {
								throw new AggregateError(
									[error, rollback],
									"Discard failed and the worktree could not be restored",
								);
							}
							throw error;
						}
					}
				} else {
					const tracked = selected.filter(
						(item) => item.unstaged !== "untracked",
					);
					if (tracked.length > 0) {
						await git([
							"restore",
							"--worktree",
							"--",
							...tracked.map(({ path }) => path),
						]);
					}
					for (const item of selected) {
						if (item.unstaged === "untracked") await removePath(dir, item.path);
					}
				}
			}),
		async commit(dir, message) {
			if (message.trim() === "")
				throw new Error("Write a commit message first");
			await exclusive(dir, async () => {
				await run(dir, ["commit", "-m", message]);
			});
		},
		diff: (dir, section) =>
			run(dir, [
				"--no-optional-locks",
				"diff",
				...(section === "staged" ? ["--cached"] : []),
				"--no-ext-diff",
				"--no-color",
			]),
	};
};
