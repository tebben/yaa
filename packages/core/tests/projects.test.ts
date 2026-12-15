import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createGitService, type GitWorktree } from "../git.ts";
import { createMachines, localMachine } from "../machine.ts";
import { createProjects, createWorktrees } from "../projects.ts";
import {
	createPluginStore,
	createUsageStore,
	openDatabase,
} from "../storage.ts";

// A git where /repo, and any folder under it, is one repository with
// default branch main, a local branch `feature` and origin's `main` and
// `fix`; anything else is no repository. Shared and remote commands are
// recorded in order, and one that names a folder in `failing` fails.
const machines = createMachines({
	local: localMachine,
	listedHost: () => undefined,
});

// What stat says of a folder that is there.
const FOLDER = { kind: "folder", size: 0, mtimeMs: 0 } as const;

// `missing` are revisions that name no commit, such as a remote branch the
// host deleted.
// `checkouts` are what `git worktree list` gives besides the main checkout.
const fakeGit = (
	failing: readonly string[] = [],
	missing: readonly string[] = [],
	checkouts: readonly GitWorktree[] = [],
) => {
	const shared: string[] = [];
	const record = async (repo: string, args: readonly string[]) => {
		const line = [repo, ...args].join(" ");
		shared.push(line);
		if (failing.some((word) => args.includes(word))) {
			throw new Error(`cannot ${args[0]}`);
		}
		return "";
	};
	return {
		shared,
		git: {
			async mainCheckout(dir: string) {
				if (!dir.startsWith("/repo")) throw new Error("not a git repository");
				return "/repo";
			},
			defaultBranch: async () => "main",
			worktrees: async () => [
				{ path: "/repo", branch: "main", bare: false, prunable: false },
				...checkouts,
			],
			currentBranch: async () => "main",
			status: async () => ({
				branch: "main",
				upstream: null,
				ahead: 0,
				behind: 0,
				changes: 3,
				conflicts: 0,
				operation: null,
			}),
			branches: async () => ({
				local: ["feature", "main"],
				remote: ["origin/fix", "origin/main"],
			}),
			unpushed: async () => 2,
			commitOf: async (
				_dir: string,
				revision: string,
			): Promise<string | undefined> =>
				missing.includes(revision) ? undefined : "tip",
			upstream: async (_repo: string, branch: string) =>
				branch === "feature"
					? { remote: "origin", branch: "feature" }
					: undefined,
			shared: record,
			async remote(repo: string, args: readonly string[]) {
				await record(repo, args);
			},
		},
	};
};

type FakeGit = ReturnType<typeof fakeGit>["git"];

const settings = () => ({
	"worktree.directory": "~/wt",
});

const setup = ({
	db = openDatabase(":memory:"),
	failing = [] as readonly string[],
	missing = [] as readonly string[],
	// The folders that exist; a test adds one after creating its worktree.
	folders = new Set<string>(),
	teardownProblem = undefined as string | undefined,
	checkouts = [] as readonly GitWorktree[],
	// Changes what the fake git does, given the commands it records.
	wrap = (git: FakeGit, _shared: string[]): FakeGit => git,
} = {}) => {
	let id = 0;
	const newId = () => `id${++id}`;
	const faked = fakeGit(failing, missing, checkouts);
	const { shared } = faked;
	const git = wrap(faked.git, shared);
	const ran: string[] = [];
	const projects = createProjects({ db, git, home: "/repo", machines, newId });
	const worktrees = createWorktrees({
		db,
		git,
		settings,
		onCreated: () => {},
		onRemoved: () => {},
		steps: {
			async setup({ worktree, index, path, checkout }) {
				ran.push(`setup ${worktree} ${index} ${path} from ${checkout}`);
				return {};
			},
			async teardown({ worktree }) {
				ran.push(`teardown ${worktree}`);
				return teardownProblem === undefined
					? {}
					: { problem: teardownProblem };
			},
			async stop(worktree) {
				ran.push(`stop ${worktree}`);
			},
		},
		machineAt: () => ({
			home: "/home/me",
			files: { stat: async (path) => (folders.has(path) ? FOLDER : undefined) },
		}),
		claim: () => () => {},
		newId,
	});
	return { db, projects, worktrees, shared, folders, ran };
};

const main = {
	id: "id2",
	branch: "main",
	path: "/repo",
	index: 0,
	archived: false,
};

describe("projects", () => {
	it("adds a repository by its main checkout, from any folder in it, with the main checkout as its first worktree", async () => {
		const { projects } = setup();
		let changes = 0;
		projects.onChange(() => {
			changes += 1;
		});
		const expected = {
			id: "id1",
			name: "repo",
			path: "/repo",
			defaultBranch: "main",
			worktrees: [main],
		};
		await expect(projects.add(" /repo/src ")).resolves.toEqual({
			project: expected,
		});
		expect(projects.list()).toEqual([expected]);
		expect(changes).toBe(1);
	});

	it("reads a leading ~ as the home folder", async () => {
		const result = await setup().projects.add("~/src");
		expect(result).toMatchObject({ project: { path: "/repo" } });
	});

	it("says why it cannot add a folder, and adds nothing", async () => {
		const { projects } = setup();
		await expect(projects.add("relative/path")).resolves.toEqual({
			problem: expect.stringContaining("full path"),
		});
		await expect(projects.add("/elsewhere")).resolves.toEqual({
			problem: "not a git repository",
		});
		await projects.add("/repo");
		await expect(projects.add("/repo/docs")).resolves.toEqual({
			problem: "/repo is already in the list",
		});
		expect(projects.list()).toHaveLength(1);
	});

	it("keeps the list in the database and removes a project with its worktrees", async () => {
		const db = openDatabase(":memory:");
		const { projects, worktrees } = setup({ db });
		await projects.add("/repo");
		await worktrees.create({ project: "id1", branch: "wt-1", base: "main" });
		expect(setup({ db }).projects.list()).toHaveLength(1);
		const [listed] = projects.list().flatMap((project) => project.worktrees);
		expect(listed).toBeDefined();
		expect(projects.worktree(listed?.id ?? "")).toEqual(listed);
		expect(projects.locate(listed?.id ?? "")).toEqual({
			project: projects.list()[0],
			worktree: listed,
		});
		let changes = 0;
		projects.onChange(() => {
			changes += 1;
		});
		projects.remove("id1");
		projects.remove("id1");
		expect(projects.list()).toEqual([]);
		expect(projects.worktree(listed?.id ?? "")).toBeUndefined();
		expect(projects.locate(listed?.id ?? "")).toBeUndefined();
		expect(changes).toBe(1);
		expect(db.prepare("SELECT count(*) AS n FROM worktrees").get()).toEqual({
			n: 0,
		});
	});

	it("gives the disk back what a removed project's worktrees held", async () => {
		const db = openDatabase(":memory:");
		const { projects } = setup({ db });
		const added = await projects.add("/repo");
		if ("problem" in added) throw new Error(added.problem);
		const [main] = added.project.worktrees;
		if (main === undefined) throw new Error("No worktree");
		const storage = createPluginStore(db);
		for (const key of Array.from({ length: 50 }, (_, index) => `k${index}`)) {
			storage.set({ plugin: "p", worktree: main.id, key }, "x".repeat(10_000));
		}
		projects.remove(added.project.id);
		expect(db.prepare("PRAGMA freelist_count").get()).toEqual({
			freelist_count: 0,
		});
	});
});

describe("worktrees", () => {
	const withProject = async (options: Parameters<typeof setup>[0] = {}) => {
		const made = setup(options);
		await made.projects.add("/repo");
		return made;
	};

	it("creates a named branch from the base under the worktree folder, with the next free index", async () => {
		const { projects, worktrees, shared } = await withProject();
		const first = await worktrees.create({
			project: "id1",
			branch: "feat/482-fix-tile-cache",
			base: "origin/main",
		});
		expect(first).toEqual({
			worktree: {
				id: "id3",
				branch: "feat/482-fix-tile-cache",
				path: "/home/me/wt/repo/feat-482-fix-tile-cache",
				index: 1,
				archived: false,
			},
		});
		expect(shared).toEqual([
			"/repo worktree add --no-track -b feat/482-fix-tile-cache /home/me/wt/repo/feat-482-fix-tile-cache origin/main",
		]);
		await worktrees.create({ project: "id1", branch: "wt-2", base: "main" });
		await worktrees.delete("id3", false);
		await worktrees.create({ project: "id1", branch: "wt-3", base: "main" });
		expect(
			projects.list()[0]?.worktrees.map(({ branch, index }) => [branch, index]),
		).toEqual([
			["main", 0],
			["wt-2", 2],
			["wt-3", 1],
		]);
	});

	it("keeps the issue a worktree is started from, across a restart", async () => {
		const db = openDatabase(":memory:");
		const { projects, worktrees } = await withProject({ db });
		const issue = {
			tracker: "github",
			key: "12",
			title: "Tiles flicker",
			url: "https://github.com/acme/maps/issues/12",
		};
		const made = await worktrees.create({
			project: "id1",
			branch: "12-tiles-flicker",
			base: "main",
			issue,
		});
		expect(made).toMatchObject({
			worktree: { branch: "12-tiles-flicker", issue },
		});
		await worktrees.create({
			project: "id1",
			branch: "13-other",
			base: "main",
		});
		expect(
			projects.list()[0]?.worktrees.map(({ branch, issue }) => [branch, issue]),
		).toEqual([
			["main", undefined],
			["12-tiles-flicker", issue],
			["13-other", undefined],
		]);
		expect(setup({ db }).projects.list()[0]?.worktrees[1]?.issue).toEqual(
			issue,
		);
	});

	it("gives a worktree a permission mode of its own, and takes it away again", async () => {
		const { projects, worktrees } = await withProject();
		const listed = () => projects.list()[0]?.worktrees[0];
		worktrees.setPermissionMode("id2", "allow");
		expect(listed()).toEqual({ ...main, permissionMode: "allow" });
		worktrees.setPermissionMode("id2", undefined);
		expect(listed()).toEqual(main);
	});

	it("keeps the branch the newest read found, when an older read ends after it", async () => {
		// Each read answers when the test says, with the branch git had as it
		// started.
		const answers: (() => void)[] = [];
		let checkedOut = "feature";
		const { projects, worktrees } = await withProject({
			wrap: (git) => ({
				...git,
				currentBranch: () => {
					const branch = checkedOut;
					return new Promise<string>((resolve) =>
						answers.push(() => resolve(branch)),
					);
				},
			}),
		});
		const older = worktrees.refreshBranch("id2");
		checkedOut = "main";
		const newer = worktrees.refreshBranch("id2");
		answers[1]?.();
		await newer;
		answers[0]?.();
		await older;
		expect(projects.list()[0]?.worktrees[0]?.branch).toBe("main");
	});

	it("checks out the base itself without a name, a remote one as a tracking branch", async () => {
		const { worktrees, shared } = await withProject();
		await worktrees.create({ project: "id1", branch: " ", base: "feature" });
		await worktrees.create({ project: "id1", branch: "", base: "origin/fix" });
		await worktrees.create({ project: "id1", branch: "", base: "origin/main" });
		expect(shared).toEqual([
			"/repo worktree add /home/me/wt/repo/feature feature",
			"/repo worktree add --track -b fix /home/me/wt/repo/fix origin/fix",
			"/repo worktree add /home/me/wt/repo/main main",
		]);
	});

	it("says why it cannot create, and adds nothing", async () => {
		const { projects, worktrees } = await withProject({
			failing: ["add"],
			folders: new Set(["/home/me/wt/repo/wt-9"]),
		});
		const problem = (branch: string, base = "main") =>
			worktrees.create({ project: "id1", branch, base });
		await expect(problem("bad branch")).resolves.toEqual({
			problem: expect.stringContaining("not a branch name"),
		});
		await expect(problem("feature")).resolves.toEqual({
			problem: expect.stringContaining("exists already"),
		});
		await expect(problem("", "nope")).resolves.toEqual({
			problem: "No branch nope",
		});
		await expect(problem("wt-9")).resolves.toEqual({
			problem: "/home/me/wt/repo/wt-9 exists already",
		});
		await expect(problem("wt-10")).resolves.toEqual({
			problem: "cannot worktree",
		});
		expect(projects.list()[0]?.worktrees).toEqual([main]);
	});

	it("creates a worktree for a request's branch checked out nowhere, fast-forwarding the local branch", async () => {
		const { worktrees, shared } = await withProject();
		const created = await worktrees.forRef({
			project: "id1",
			branch: "feature",
			ref: "pull/42/head",
		});
		expect(created).toEqual({
			how: "created",
			worktree: {
				id: "id3",
				branch: "feature",
				path: "/home/me/wt/repo/feature",
				index: 1,
				archived: false,
			},
		});
		expect(shared).toEqual([
			"/repo fetch --quiet origin pull/42/head:refs/heads/feature",
			"/repo worktree add /home/me/wt/repo/feature feature",
		]);
	});

	it("keeps a local branch the request's head would move back, and says so", async () => {
		let fetches = 0;
		const { worktrees, shared } = await withProject({
			wrap: (git, recorded) => ({
				...git,
				async remote(dir, args) {
					fetches += 1;
					recorded.push(`${dir} ${args.join(" ")}`);
					if (fetches === 1) throw new Error("rejected (non-fast-forward)");
				},
			}),
		});
		const created = await worktrees.forRef({
			project: "id1",
			branch: "feature",
			ref: "pull/42/head",
		});
		expect(created).toMatchObject({
			how: "created",
			worktree: { branch: "feature" },
			note: "feature here has commits the request lacks, or the request was force-pushed, so it is kept as it is",
		});
		expect(shared.slice(-3)).toEqual([
			"/repo fetch --quiet origin pull/42/head:refs/heads/feature",
			"/repo fetch --quiet origin pull/42/head",
			"/repo worktree add /home/me/wt/repo/feature feature",
		]);
	});

	it("opens a request where git has its branch checked out, listing a worktree made outside yaa, never detached", async () => {
		const { worktrees, shared, ran, projects } = await withProject({
			checkouts: [
				{
					path: "/elsewhere/feature",
					branch: "feature",
					bare: false,
					prunable: false,
				},
			],
		});
		const found = await worktrees.forRef({
			project: "id1",
			branch: "feature",
			ref: "pull/42/head",
		});
		const adopted = {
			id: "id3",
			branch: "feature",
			path: "/elsewhere/feature",
			index: 1,
			archived: false,
		};
		expect(found).toEqual({ how: "adopted", worktree: adopted });
		// Fetched only to compare; no worktree added, no setup run.
		expect(shared).toEqual(["/repo fetch --quiet origin pull/42/head"]);
		expect(ran).toEqual([]);
		expect(projects.list()[0]?.worktrees).toEqual([main, adopted]);
		// Listed now, it is the one opened again.
		await expect(
			worktrees.forRef({
				project: "id1",
				branch: "feature",
				ref: "pull/42/head",
			}),
		).resolves.toEqual({ how: "listed", worktree: adopted });
	});

	it("says when the checked out branch is not at the request's head", async () => {
		const { worktrees: behind, shared } = await withProject({
			checkouts: [
				{ path: "/repo/wt", branch: "feature", bare: false, prunable: false },
			],
			wrap: (git) => ({
				...git,
				commitOf: async (_dir: string, revision: string) =>
					revision === "FETCH_HEAD" ? "new" : "old",
			}),
		});
		await expect(
			behind.forRef({ project: "id1", branch: "feature", ref: "pull/42/head" }),
		).resolves.toMatchObject({
			how: "adopted",
			note: "feature in /repo/wt is not at the request's head: pull or push there to line them up",
		});
		expect(shared).toEqual(["/repo fetch --quiet origin pull/42/head"]);
	});

	it("adopts a listed checkout by its project, where git cannot tell the folder's repository from here", async () => {
		// As over SSH, or a folder git does not resolve to the main checkout
		// alike: the project's own worktree list is what counts.
		const { worktrees } = await withProject({
			checkouts: [
				{ path: "/elsewhere/x", branch: "x", bare: false, prunable: false },
			],
		});
		await expect(worktrees.found("id1")).resolves.toEqual([
			{ path: "/elsewhere/x", branch: "x" },
		]);
		await expect(worktrees.adopt("/elsewhere/x")).resolves.toBeUndefined();
		await expect(worktrees.adopt("/elsewhere/x", "id1")).resolves.toEqual({
			project: "id1",
			worktree: {
				id: "id3",
				branch: "x",
				path: "/elsewhere/x",
				index: 1,
				archived: false,
			},
		});
		await expect(worktrees.adopt("/repo/src", "id1")).resolves.toBeUndefined();
	});

	it("lists the checkouts git has that yaa does not, and adopts the one holding a folder", async () => {
		const checkouts = [
			{ path: "/repo/wt/a", branch: "a", bare: false, prunable: false },
			{ path: "/repo/wt/b", branch: null, bare: false, prunable: false },
			{ path: "/repo/wt/gone", branch: "g", bare: false, prunable: true },
		];
		const { worktrees, ran } = await withProject({ checkouts });
		await expect(worktrees.found("id1")).resolves.toEqual([
			{ path: "/repo/wt/a", branch: "a" },
			{ path: "/repo/wt/b", branch: null },
		]);
		const adopted = {
			id: "id3",
			branch: "a",
			path: "/repo/wt/a",
			index: 1,
			archived: false,
		};
		await expect(worktrees.adopt("/repo/wt/a/src/")).resolves.toEqual({
			project: "id1",
			worktree: adopted,
		});
		// Listed already, it is given back.
		await expect(worktrees.adopt("/repo/wt/a")).resolves.toEqual({
			project: "id1",
			worktree: adopted,
		});
		await expect(worktrees.found("id1")).resolves.toEqual([
			{ path: "/repo/wt/b", branch: null },
		]);
		await expect(worktrees.adopt("/repo/wt/b")).resolves.toEqual({
			problem:
				"/repo/wt/b is on no branch: check out a branch there, then add it",
		});
		// The main checkout and a folder of no listed project are not for it.
		await expect(worktrees.adopt("/repo/src")).resolves.toBeUndefined();
		await expect(worktrees.adopt("/other")).resolves.toBeUndefined();
		expect(ran).toEqual([]);
	});

	it("reviews in the worktree that already checks out the branch, with real git", async () => {
		const root = mkdtempSync(join(tmpdir(), "yaa-worktree-detached-"));
		try {
			const git = createGitService({ machineAt: () => localMachine });
			const origin = join(root, "origin.git");
			const repo = join(root, "companion-parent");
			const external = join(root, "external-wt");
			const wtRoot = join(root, "wt");
			const gitEnvArgs = [
				"-c",
				"user.name=Test",
				"-c",
				"user.email=test@example.com",
			];
			await git.shared(root, ["init", "--bare", "-b", "dev", origin]);
			await git.shared(root, ["clone", origin, repo]);
			writeFileSync(join(repo, "base.txt"), "base\n");
			await git.shared(repo, ["add", "base.txt"]);
			await git.shared(repo, [...gitEnvArgs, "commit", "-m", "initial"]);
			await git.shared(repo, ["push", "-u", "origin", "dev"]);

			await git.shared(repo, ["checkout", "-b", "f/INNO-1094-usage-billing"]);
			writeFileSync(join(repo, "billing.txt"), "usage\n");
			await git.shared(repo, ["add", "billing.txt"]);
			await git.shared(repo, [...gitEnvArgs, "commit", "-m", "billing"]);
			await git.shared(repo, [
				"push",
				"-u",
				"origin",
				"f/INNO-1094-usage-billing",
			]);
			await git.shared(repo, [
				"push",
				"origin",
				"HEAD:refs/merge-requests/42/head",
			]);
			await git.shared(repo, ["checkout", "dev"]);
			await git.shared(repo, [
				"worktree",
				"add",
				external,
				"f/INNO-1094-usage-billing",
			]);

			const db = openDatabase(":memory:");
			let n = 0;
			const newId = () => `id${++n}`;
			const projects = createProjects({ db, git, home: root, machines, newId });
			const added = await projects.add(repo);
			if ("problem" in added) throw new Error(added.problem);

			const worktrees = createWorktrees({
				db,
				git,
				onCreated: () => {},
				onRemoved: () => {},
				settings: () => ({
					"worktree.directory": wtRoot,
				}),
				steps: {
					setup: async () => ({}),
					teardown: async () => ({}),
					stop: async () => {},
				},
				machineAt: () => ({ home: root, files: localMachine.files }),
				claim: () => () => {},
				newId,
			});

			const created = await worktrees.forRef({
				project: added.project.id,
				branch: "f/INNO-1094-usage-billing",
				ref: "merge-requests/42/head",
			});
			expect(created).toMatchObject({
				how: "adopted",
				worktree: {
					branch: "f/INNO-1094-usage-billing",
					path: external,
				},
			});
			expect(created).not.toHaveProperty("note");
			if ("problem" in created) throw new Error(created.problem);
			expect(existsSync(join(created.worktree.path, "billing.txt"))).toBe(true);
			expect(
				projects
					.list()[0]
					?.worktrees.some((wt) => wt.id === created.worktree.id),
			).toBe(true);

			const status = await git.status(created.worktree.path);
			expect(status.changes).toBe(0);
			const changes = await git.branchChanges(created.worktree.path, "dev");
			expect(changes.files.map((f) => f.path)).toEqual(["billing.txt"]);
			const state = await git.state(created.worktree.path, "dev");
			expect(state.branch).toBe("f/INNO-1094-usage-billing");
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	it("tells what deleting would lose, and never archives or deletes the main checkout", async () => {
		const { db, worktrees, folders } = await withProject();
		await worktrees.create({ project: "id1", branch: "", base: "feature" });
		await worktrees.create({ project: "id1", branch: "", base: "origin/fix" });
		folders.add("/home/me/wt/repo/feature");
		const addChat = db.prepare(
			"INSERT INTO chats (id, worktree_id, provider, agent_session, created_at) VALUES (?, 'id3', 'claude', 's', 0)",
		);
		addChat.run("c1");
		addChat.run("c2");
		await expect(worktrees.deleteCheck("id3")).resolves.toEqual({
			folder: true,
			changes: 3,
			unpushed: 2,
			chats: 2,
			remoteBranch: "origin/feature",
			merged: null,
		});
		// A merged request whose head is the branch's tip holds its commits,
		// though a squash merge left them off the default branch.
		worktrees.setRequest("id3", {
			number: 7,
			state: "merged",
			url: "",
			headSha: "tip",
		});
		await expect(worktrees.deleteCheck("id3")).resolves.toMatchObject({
			unpushed: 0,
			merged: 7,
		});
		worktrees.setRequest("id3", {
			number: 7,
			state: "merged",
			url: "",
			headSha: "older",
		});
		await expect(worktrees.deleteCheck("id3")).resolves.toMatchObject({
			unpushed: 2,
			merged: null,
		});
		await expect(worktrees.deleteCheck("id4")).resolves.toMatchObject({
			folder: false,
			changes: 0,
			chats: 0,
			remoteBranch: null,
		});
		await expect(worktrees.deleteCheck("id2")).rejects.toThrow("main checkout");
		await expect(worktrees.archive("id2")).rejects.toThrow("main checkout");
		await expect(worktrees.delete("id2", false)).rejects.toThrow(
			"main checkout",
		);
	});

	it("deletes the branch on the remote only once its request is merged and the remote still has it", async () => {
		const merged = {
			number: 7,
			state: "merged",
			url: "",
			headSha: "tip",
		} as const;
		const { projects, worktrees, shared, folders } = await withProject();
		await worktrees.create({ project: "id1", branch: "", base: "feature" });
		folders.add("/home/me/wt/repo/feature");
		worktrees.setRequest("id3", merged);
		shared.length = 0;
		await expect(worktrees.delete("id3", false)).resolves.toEqual({});
		expect(shared).toEqual([
			"/repo worktree remove /home/me/wt/repo/feature",
			// A squash merge leaves the commits off the default branch.
			"/repo branch -D feature",
			"/repo push origin --delete feature",
		]);
		expect(projects.list()[0]?.worktrees).toEqual([main]);

		const open = await withProject();
		await open.worktrees.create({
			project: "id1",
			branch: "",
			base: "feature",
		});
		open.worktrees.setRequest("id3", { ...merged, state: "open" });
		open.shared.length = 0;
		await expect(open.worktrees.delete("id3", true)).resolves.toEqual({});
		expect(open.shared).toEqual([
			"/repo worktree prune",
			"/repo branch -D feature",
		]);

		const gone = await withProject({
			missing: ["refs/remotes/origin/feature"],
		});
		await gone.worktrees.create({
			project: "id1",
			branch: "",
			base: "feature",
		});
		gone.worktrees.setRequest("id3", merged);
		await expect(gone.worktrees.deleteCheck("id3")).resolves.toMatchObject({
			remoteBranch: null,
		});
		gone.shared.length = 0;
		await expect(gone.worktrees.delete("id3", false)).resolves.toEqual({});
		expect(gone.shared).toEqual([
			"/repo worktree prune",
			"/repo branch -D feature",
		]);
	});

	it("removes a worktree's folder and keeps its branch", async () => {
		const { projects, worktrees, shared } = await withProject();
		await worktrees.create({ project: "id1", branch: "", base: "feature" });
		shared.length = 0;
		await expect(worktrees.remove("id3", false)).resolves.toEqual({});
		expect(shared).toEqual(["/repo worktree prune"]);
		expect(projects.list()[0]?.worktrees).toEqual([main]);
	});

	it("keeps a worktree whose folder git will not remove, and forgets one whose branch it will not delete", async () => {
		const removeFails = await withProject({ failing: ["remove"] });
		await removeFails.worktrees.create({
			project: "id1",
			branch: "wt-1",
			base: "main",
		});
		removeFails.folders.add("/home/me/wt/repo/wt-1");
		await expect(removeFails.worktrees.delete("id3", false)).resolves.toEqual({
			problem: "cannot worktree",
		});
		expect(removeFails.projects.list()[0]?.worktrees).toHaveLength(2);

		const branchFails = await withProject({ failing: ["-d"] });
		await branchFails.worktrees.create({
			project: "id1",
			branch: "wt-1",
			base: "main",
		});
		await expect(branchFails.worktrees.delete("id3", false)).resolves.toEqual({
			problem: "The worktree is deleted, but not its branch: cannot branch",
		});
		expect(branchFails.projects.list()[0]?.worktrees).toEqual([main]);

		const pushFails = await withProject({ failing: ["push"] });
		await pushFails.worktrees.create({
			project: "id1",
			branch: "",
			base: "feature",
		});
		pushFails.worktrees.setRequest("id3", {
			number: 7,
			state: "merged",
			url: "",
			headSha: "tip",
		});
		await expect(pushFails.worktrees.delete("id3", false)).resolves.toEqual({
			problem:
				"The worktree is deleted, but its branch on origin is kept: cannot push",
		});
	});

	it("takes a worktree out of use before removing its folder, and back when that fails", async () => {
		for (const failing of [[], ["remove"]]) {
			const { worktrees, shared, folders } = await withProject({ failing });
			await worktrees.create({ project: "id1", branch: "wt-1", base: "main" });
			folders.add("/home/me/wt/repo/wt-1");
			shared.length = 0;
			worktrees.onChange(() =>
				shared.push(`changed, leaving [${[...worktrees.leaving()]}]`),
			);
			await worktrees.remove("id3", false);
			expect(shared).toEqual([
				"changed, leaving [id3]",
				"/repo worktree remove /home/me/wt/repo/wt-1",
				"changed, leaving []",
			]);
		}
	});

	it("sets a worktree up after creating it, and tears it down before removing its folder", async () => {
		const { worktrees, folders, ran } = await withProject();
		await worktrees.create({ project: "id1", branch: "wt-1", base: "main" });
		await worktrees.create({ project: "id1", branch: "wt-2", base: "main" });
		folders.add("/home/me/wt/repo/wt-1");
		await worktrees.delete("id3", false);
		await worktrees.delete("id4", false);
		expect(ran).toEqual([
			"setup id3 1 /home/me/wt/repo/wt-1 from /repo",
			"setup id4 2 /home/me/wt/repo/wt-2 from /repo",
			"teardown id3",
			// Its folder is gone, so there is nowhere to run commands.
			"stop id4",
		]);
	});

	it("keeps a worktree whose teardown fails, but still archives it", async () => {
		const { projects, worktrees, folders, shared } = await withProject({
			teardownProblem: "make down: exit code 2",
		});
		await worktrees.create({ project: "id1", branch: "wt-1", base: "main" });
		folders.add("/home/me/wt/repo/wt-1");
		shared.length = 0;
		await expect(worktrees.delete("id3", true)).resolves.toEqual({
			problem: expect.stringContaining("make down: exit code 2"),
		});
		expect(shared).toEqual([]);
		expect(projects.list()[0]?.worktrees).toHaveLength(2);
		await worktrees.archive("id3");
		expect(projects.list()[0]?.worktrees[1]).toMatchObject({ archived: true });
	});

	it("keeps a removed worktree's usage, filed under the branch it had", async () => {
		const { db, projects, worktrees } = setup();
		await projects.add("/repo");
		const result = await worktrees.create({
			project: "id1",
			branch: "wt-123",
			base: "main",
		});
		if (!("worktree" in result)) throw new Error(result.problem);
		const { id, branch } = result.worktree;
		const usage = createUsageStore(db);
		const turn = {
			endedAt: 1,
			project: "id1",
			worktree: id,
			branch,
			chat: "c",
			provider: "claude",
			model: "m",
			agentTime: 5,
			turn: true,
		};
		usage.add({
			...turn,
			tokens: {
				input: 1,
				output: 2,
				reasoning: null,
				cacheRead: 3,
				cacheWrite: 4,
			},
		});
		// Work that reported no tokens still counts its time.
		usage.add({ ...turn, tokens: undefined });
		await worktrees.delete(id, false);
		const kept = [
			{
				provider: "claude",
				model: "m",
				agentTime: 10,
				tokens: {
					input: 1,
					output: 2,
					reasoning: null,
					cacheRead: 3,
					cacheWrite: 4,
				},
			},
		];
		expect(usage.owner(id)).toEqual({
			project: "id1",
			branch,
			path: undefined,
		});
		expect(usage.worktree(id)).toEqual(kept);
		// Removing the project keeps it all, and adding it back takes it up.
		projects.remove("id1");
		expect(usage.owner(id)?.project).toBe("id1");
		expect(usage.owner("id2")).toMatchObject({ branch: "main" });
		expect(usage.worktree(id)).toEqual(kept);
		await expect(projects.add("/repo")).resolves.toMatchObject({
			project: { id: "id1" },
		});
	});

	it("archives a worktree, keeping it and its index, and restores it while its folder is there", async () => {
		const { projects, worktrees, shared, folders, ran } = await withProject();
		await worktrees.create({ project: "id1", branch: "wt-1", base: "main" });
		folders.add("/home/me/wt/repo/wt-1");
		shared.length = 0;
		await worktrees.archive("id3");
		expect(shared).toEqual([]);
		expect(ran).toContain("stop id3");
		expect(projects.list()[0]?.worktrees[1]).toMatchObject({
			index: 1,
			archived: true,
		});
		expect(await worktrees.restore("id3")).toEqual({});
		expect(projects.list()[0]?.worktrees[1]).toMatchObject({ archived: false });
		await worktrees.archive("id3");
		folders.delete("/home/me/wt/repo/wt-1");
		expect(await worktrees.restore("id3")).toEqual({
			problem: expect.stringContaining("is gone"),
		});
	});
});
