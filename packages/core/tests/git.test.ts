import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
	createGitService,
	outputTail,
	parseBranchChanges,
	parseBranches,
	parseCommitFiles,
	parseIgnoredFiles,
	parseLog,
	parseStashes,
	parseStatus,
	parseWorktreeList,
} from "../git.ts";
import { localMachine } from "../machine.ts";

describe("parseStatus", () => {
	it("reads the branch, upstream, ahead and behind, and counts changed files", () => {
		const output = [
			"# branch.oid 1234",
			"# branch.head main",
			"# branch.upstream origin/main",
			"# branch.ab +2 -1",
			"1 .M N... 100644 100644 100644 aa bb src/a.ts",
			"2 R. N... 100644 100644 100644 aa bb R100 src/b.ts\tsrc/old.ts",
			"u UU N... 100644 100644 100644 100644 aa bb cc src/c.ts",
			"? notes.md",
			"",
		].join("\n");
		expect(parseStatus(output)).toEqual({
			branch: "main",
			upstream: "origin/main",
			ahead: 2,
			behind: 1,
			changes: 4,
			conflicts: 1,
		});
	});

	it("gives no branch when detached and no counts without an upstream", () => {
		expect(
			parseStatus("# branch.oid 1234\n# branch.head (detached)\n"),
		).toEqual({
			branch: null,
			upstream: null,
			ahead: 0,
			behind: 0,
			changes: 0,
			conflicts: 0,
		});
	});
});

describe("parseIgnoredFiles", () => {
	it("keeps the files nearest the top, and says when some are left out", () => {
		const output = "dist/deep/a.js\0.env\0dist/repo/\0dist/b.js\0";
		expect(parseIgnoredFiles(output, 2)).toEqual({
			paths: [".env", "dist/b.js"],
			truncated: true,
		});
		expect(parseIgnoredFiles(output, 3).truncated).toBe(false);
	});
});

describe("parseLog", () => {
	it("reads commits with their refs, and says which side only has them", () => {
		const commit = (hash: string, parents: string, refs: string) =>
			[hash, parents, "Ann", "60", refs, ""].join("\0");
		const output = [
			commit("aa", "bb cc", "HEAD -> refs/heads/feat/a, tag: refs/tags/v1"),
			commit("bb", "", "refs/remotes/origin/main, refs/remotes/origin/HEAD"),
			commit("cc", "", "refs/stash"),
		].join("\0");
		const commits = parseLog(`${output}\0`, {
			head: "aa",
			unpushed: new Set(["aa"]),
			unpulled: new Set(["bb"]),
		});
		expect(commits.map(({ place, refs }) => ({ place, refs }))).toEqual([
			{
				place: "local",
				refs: [
					{ kind: "local", name: "feat/a", head: true },
					{ kind: "tag", name: "v1", head: false },
				],
			},
			{
				place: "remote",
				refs: [{ kind: "remote", name: "origin/main", head: false }],
			},
			{ place: "shared", refs: [] },
		]);
		expect(commits[0]).toMatchObject({
			parents: ["bb", "cc"],
			authoredAt: 60_000,
			subject: "",
			head: true,
		});
	});
});

describe("parseCommitFiles", () => {
	it("joins each file's status with its line counts, renames and binaries too", () => {
		const output = [
			":100644 100644 aa bb M",
			"a.ts",
			":100644 100644 aa bb R087",
			"old.ts",
			"new.ts",
			":000000 100644 00 bb A",
			"logo.png",
			"3\t1\ta.ts",
			"2\t0\t",
			"old.ts",
			"new.ts",
			"-\t-\tlogo.png",
			"",
		].join("\0");
		expect(parseCommitFiles(output)).toEqual([
			{ path: "a.ts", status: "modified", added: 3, removed: 1 },
			{
				path: "new.ts",
				originalPath: "old.ts",
				status: "renamed",
				added: 2,
				removed: 0,
			},
			{ path: "logo.png", status: "added", added: null, removed: null },
		]);
	});
});

describe("parseStashes", () => {
	it("takes the branch out of git's subject", () => {
		const output = [
			"aa",
			"1",
			"On feat/a: try it: again",
			"bb",
			"2",
			"WIP on (no branch): 1234 subject",
			"",
		].join("\0");
		expect(parseStashes(output)).toEqual([
			{ hash: "aa", at: 1000, branch: "feat/a", message: "try it: again" },
			{ hash: "bb", at: 2000, branch: null, message: "1234 subject" },
		]);
	});
});

describe("outputTail", () => {
	it("keeps the last drawing of a redrawn line", () => {
		expect(outputTail("remote: a\r\nWriting 1%\rWriting 100%\r\n")).toBe(
			"remote: a\nWriting 100%",
		);
	});
});

describe("parseWorktreeList", () => {
	it("reads each checkout with its branch, the main one first", () => {
		const output =
			"worktree /repo\nHEAD 1234\nbranch refs/heads/main\n\nworktree /wt/a\nHEAD 5678\nbranch refs/heads/f/a\n\nworktree /wt/b\nHEAD 9abc\ndetached\n\nworktree /wt/gone\nHEAD 9abc\nbranch refs/heads/gone\nprunable gitdir file points to non-existent location\n\n";
		expect(parseWorktreeList(output)).toEqual([
			{ path: "/repo", branch: "main", bare: false, prunable: false },
			{ path: "/wt/a", branch: "f/a", bare: false, prunable: false },
			{ path: "/wt/b", branch: null, bare: false, prunable: false },
			{ path: "/wt/gone", branch: "gone", bare: false, prunable: true },
		]);
		expect(parseWorktreeList("worktree /repo.git\nbare\n\n")).toEqual([
			{ path: "/repo.git", branch: null, bare: true, prunable: false },
		]);
		expect(parseWorktreeList("")).toEqual([]);
	});
});

describe("parseBranches", () => {
	it("lists local branches, then remote ones without HEAD, each sorted", () => {
		const output = [
			"refs/heads/main",
			"refs/heads/feat/a",
			"refs/remotes/origin/HEAD",
			"refs/remotes/origin/main",
			"refs/remotes/fork/b",
			"",
		].join("\n");
		expect(parseBranches(output)).toEqual({
			local: ["feat/a", "main"],
			remote: ["fork/b", "origin/main"],
		});
	});
});

describe("git service", () => {
	// A git that records when each command starts and ends, and finishes a
	// command only when the test says so.
	const controlledGit = () => {
		const log: string[] = [];
		const finish = new Map<string, (out: string) => void>();
		const run = (dir: string, args: readonly string[]) => {
			const name = `${dir} ${args.join(" ")}`;
			log.push(`start ${name}`);
			return new Promise<string>((resolve, reject) => {
				finish.set(name, (out) => {
					log.push(`end ${name}`);
					if (out === "fail") reject(new Error(name));
					else resolve(out);
				});
			});
		};
		// The queue starts commands a tick after they are queued, and the
		// next one a tick after one ends.
		const settle = () => new Promise((resolve) => setImmediate(resolve));
		const end = async (name: string, out = "") => {
			await settle();
			finish.get(name)?.(out);
			await settle();
		};
		return { log, run, end };
	};

	it("runs shared commands one at a time per repository, in order, past a failure", async () => {
		const { log, run, end } = controlledGit();
		const git = createGitService({ machineAt: () => localMachine, run });
		const first = git.shared("/a", ["fetch"]);
		const second = git.shared("/a", ["gc"]);
		const other = git.shared("/b", ["fetch"]);
		await end("/a fetch", "fail");
		await expect(first).rejects.toThrow("/a fetch");
		await end("/a gc", "done");
		await expect(second).resolves.toBe("done");
		await end("/b fetch");
		await other;
		expect(log).toEqual([
			"start /a fetch",
			"start /b fetch",
			"end /a fetch",
			"start /a gc",
			"end /a gc",
			"end /b fetch",
		]);
	});

	it("counts the same changes in the status as in the list of changes", async () => {
		const dir = mkdtempSync(join(tmpdir(), "yaa-status-"));
		try {
			execFileSync("git", ["init", "-q", "-b", "main"], { cwd: dir });
			mkdirSync(join(dir, "new"));
			writeFileSync(join(dir, "new", "a.txt"), "a");
			writeFileSync(join(dir, "new", "b.txt"), "b");
			const service = createGitService({ machineAt: () => localMachine });
			const status = await service.status(dir);
			expect(status.changes).toBe(2);
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});

	it("says a folder outside any repository is not in one", async () => {
		const dir = mkdtempSync(join(tmpdir(), "yaa-git-none-"));
		try {
			const service = createGitService({ machineAt: () => localMachine });
			await expect(service.mainCheckout(dir)).rejects.toThrow(
				`${dir} is not in a git repository.`,
			);
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});

	it("reads no history from a branch without a commit, then the first one", async () => {
		const dir = mkdtempSync(join(tmpdir(), "yaa-unborn-"));
		const git = (...args: string[]) => execFileSync("git", args, { cwd: dir });
		try {
			git("init", "-q", "-b", "main");
			const service = createGitService({ machineAt: () => localMachine });
			await expect(service.subjects(dir, 5)).resolves.toEqual([]);
			git(
				"-c",
				"user.name=Test",
				"-c",
				"user.email=test@example.invalid",
				"commit",
				"-q",
				"--allow-empty",
				"-m",
				"First",
			);
			await expect(service.subjects(dir, 5)).resolves.toEqual(["First"]);
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});

	it("runs a remote command beside a shared command that has not ended", async () => {
		let endGc = () => {};
		const git = createGitService({
			machineAt: () => localMachine,
			run: (_dir, args) =>
				args[0] === "worktree"
					? Promise.resolve("worktree /a\n")
					: new Promise((resolve) => {
							endGc = () => resolve("");
						}),
			network: async (dir, args) => {
				remote.push(`${dir} ${args.join(" ")}`);
			},
		});
		const remote: string[] = [];
		const gc = git.shared("/a", ["gc"]);
		await git.remote("/a", ["push", "origin", "--delete", "old"]);
		expect(remote).toEqual(["/a push origin --delete old"]);
		endGc();
		await gc;
	});

	it("names the default branch from origin's HEAD, else the checked-out branch", async () => {
		const withRemote = createGitService({
			machineAt: () => localMachine,
			run: async (_dir, args) =>
				args.includes("refs/remotes/origin/HEAD") ? "origin/trunk\n" : "work\n",
		});
		await expect(withRemote.defaultBranch("/r")).resolves.toBe("trunk");
		const local = createGitService({
			machineAt: () => localMachine,
			run: async (_dir, args) => {
				if (args.includes("refs/remotes/origin/HEAD")) throw new Error("none");
				return "main\n";
			},
		});
		await expect(local.defaultBranch("/r")).resolves.toBe("main");
	});

	it("links a file's lines at a commit only while the text is the commit's and a remote has it", async () => {
		const gitWith =
			({ tracked = true, changed = false, onRemote = true } = {}) =>
			async (_dir: string, args: readonly string[]) => {
				const [command] = args;
				if (command === "rev-parse") return "abc123\n";
				if (command === "ls-tree") return tracked ? "src/a.ts\n" : "";
				if (command === "diff") return changed ? "src/a.ts\n" : "";
				if (command === "branch") {
					return onRemote ? "refs/remotes/origin/main\n" : "";
				}
				throw new Error(`unexpected git ${args.join(" ")}`);
			};
		const at = (
			options: Parameters<typeof gitWith>[0],
			source = "worktree" as const,
		) =>
			createGitService({
				machineAt: () => localMachine,
				run: gitWith(options),
			}).pushedCommit("/r", "src/a.ts", source);
		await expect(at({})).resolves.toEqual({
			commit: "abc123",
			remote: "origin",
		});
		await expect(at({ changed: true })).resolves.toBeNull();
		await expect(at({ tracked: false })).resolves.toBeNull();
		await expect(at({ onRemote: false })).resolves.toBeNull();
		await expect(
			createGitService({
				machineAt: () => localMachine,
				run: gitWith({ changed: true }),
			}).pushedCommit("/r", "src/a.ts", {
				commit: "def456",
			}),
		).resolves.toEqual({ commit: "def456", remote: "origin" });
	});
});

describe("parseBranchChanges", () => {
	it("reads kinds, renames and line counts, binary files without counts", () => {
		const nameStatus = [
			"M",
			"src/a.ts",
			"A",
			"src/new.ts",
			"R087",
			"src/old.ts",
			"src/moved.ts",
			"D",
			"logo.png",
			"",
		].join("\0");
		const numstat = [
			"3\t1\tsrc/a.ts",
			"10\t0\tsrc/new.ts",
			"2\t2\t",
			"src/old.ts",
			"src/moved.ts",
			"-\t-\tlogo.png",
			"",
		].join("\0");
		expect(parseBranchChanges(nameStatus, numstat)).toEqual([
			{ path: "src/a.ts", kind: "modified", added: 3, removed: 1 },
			{ path: "src/new.ts", kind: "added", added: 10, removed: 0 },
			{
				path: "src/moved.ts",
				originalPath: "src/old.ts",
				kind: "renamed",
				added: 2,
				removed: 2,
			},
			{ path: "logo.png", kind: "deleted", added: null, removed: null },
		]);
	});

	it("reads nothing from an empty diff", () => {
		expect(parseBranchChanges("", "")).toEqual([]);
	});
});
