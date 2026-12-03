// Fills a dev app's new data folder with the demo project and its worktrees,
// made through core as the app would.
import { existsSync } from "node:fs";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { coreSettings } from "@yaa/contracts/settings";
import { createGitService } from "@yaa/core/git";
import { createProjects, createWorktrees } from "@yaa/core/projects";
import {
	createProjectConnectorStore,
	createUsageStore,
	openDatabase,
} from "@yaa/core/storage";
import { createRepository, pushTeammate } from "./repository.ts";
import { scenarios } from "./scenarios.ts";

const addToDatabase = async (
	dataDir: string,
	root: string,
	repository: Awaited<ReturnType<typeof createRepository>>,
) => {
	// Worktrees stay in the data folder, apart from the real ones, those made
	// from the dev app later too.
	const worktreeFolder = join(root, "worktrees");
	await writeFile(
		join(dataDir, "settings.json"),
		`${JSON.stringify({ "worktree.directory": worktreeFolder }, null, "\t")}\n`,
	);
	const db = openDatabase(join(dataDir, "yaa.db"));
	try {
		const git = createGitService();
		const projects = createProjects({ db, git, home: homedir() });
		const added = await projects.add(repository.project);
		if ("problem" in added) throw new Error(added.problem);
		createProjectConnectorStore(db).set(added.project.id, {
			sourceControl: "fake-connector",
			issueTracker: "fake-connector",
			// What the fake Jira shows once it is chosen as the tracker.
			config: { "fake-connector.jira.projectKeys": "APP" },
		});
		const worktrees = createWorktrees({
			db,
			git,
			home: homedir(),
			settings: () => ({
				"worktree.directory": worktreeFolder,
				"worktree.branchTemplate":
					coreSettings["worktree.branchTemplate"].parse(undefined),
				"worktree.ticketPrefix":
					coreSettings["worktree.ticketPrefix"].parse(undefined),
			}),
			// The seeded worktrees run no steps; ones made in the app do.
			steps: {
				setup: async () => ({}),
				teardown: async () => ({}),
				stop: async () => {},
			},
		});
		// Worktrees start from main before the teammate's commits arrive.
		const made = [];
		for (const scenario of scenarios) {
			const result = await worktrees.create({
				project: added.project.id,
				text: scenario.name,
				base: "main",
				issue: scenario.issue,
			});
			if ("problem" in result) throw new Error(result.problem);
			made.push({ scenario, worktree: result.worktree });
		}
		await pushTeammate(repository);
		const usage = createUsageStore(db);
		const hour = 3_600_000;
		const day = 24 * hour;
		const now = Date.now();
		const main = added.project.worktrees[0];
		if (main !== undefined) {
			usage.add({
				endedAt: now - 2 * day,
				project: added.project.id,
				worktree: main.id,
				branch: main.branch,
				chat: "demo-main",
				provider: "copilot",
				model: "gpt-5",
				tokens: { input: 6200, cached: 18_400, output: 1900 },
				agentTime: 312_000,
			});
		}
		const seedUsage = (name: string, worktree: string, branch: string) => {
			if (name === "search") {
				usage.add({
					endedAt: now - 2 * hour,
					project: added.project.id,
					worktree,
					branch,
					chat: "demo-search-1",
					provider: "claude",
					model: "claude-sonnet-4-6",
					tokens: { input: 24_800, cached: 410_000, output: 8400 },
					agentTime: 780_000,
				});
				usage.add({
					endedAt: now - 1 * day,
					project: added.project.id,
					worktree,
					branch,
					chat: "demo-search-2",
					provider: "claude",
					model: "claude-opus-4-6",
					tokens: { input: 11_200, cached: 190_000, output: 4100 },
					agentTime: 465_000,
				});
			} else if (name === "theme") {
				usage.add({
					endedAt: now - 5 * hour,
					project: added.project.id,
					worktree,
					branch,
					chat: "demo-theme",
					provider: "claude",
					model: "claude-sonnet-4-6",
					tokens: { input: 9500, cached: 120_000, output: 3200 },
					agentTime: 245_000,
				});
			} else if (name === "experiment") {
				usage.add({
					endedAt: now - 4 * day,
					project: added.project.id,
					worktree,
					branch,
					chat: "demo-experiment",
					provider: "copilot",
					model: "gpt-5",
					tokens: { input: 15_400, cached: 85_000, output: 5100 },
					agentTime: 540_000,
				});
			} else if (name === "old-export") {
				usage.add({
					endedAt: now - 3 * day,
					project: added.project.id,
					worktree,
					branch,
					chat: "demo-old-export-recent",
					provider: "claude",
					model: "claude-sonnet-4-6",
					tokens: { input: 8400, cached: 64_000, output: 2700 },
					agentTime: 195_000,
				});
				usage.add({
					endedAt: now - 12 * day,
					project: added.project.id,
					worktree,
					branch,
					chat: "demo-old-export-older",
					provider: "claude",
					model: "claude-sonnet-4-6",
					tokens: { input: 19_000, cached: 140_000, output: 6200 },
					agentTime: 610_000,
				});
			}
		};
		for (const { scenario, worktree } of made) {
			await scenario.prepare(worktree.path);
			seedUsage(scenario.name, worktree.id, worktree.branch);
			if (scenario.settled) {
				await worktrees.finish(worktree.id, "settle", false);
			} else if (scenario.removed) {
				const finished = await worktrees.finish(
					worktree.id,
					"deleteBranch",
					true,
				);
				if (finished.problem !== undefined) {
					throw new Error(finished.problem);
				}
			}
		}
	} finally {
		db.close();
	}
};

// Seeds a data folder that has no database yet. A failure leaves the folder
// without one, so the next start tries again.
export const seedDemo = async (dataDir: string) => {
	const database = join(dataDir, "yaa.db");
	const root = join(dataDir, "demo");
	if (existsSync(database)) return false;
	if (existsSync(root)) {
		throw new Error(
			`${root} is in the way of the demo: remove it, or start with --fresh`,
		);
	}
	await mkdir(root, { recursive: true });
	try {
		await addToDatabase(dataDir, root, await createRepository(root));
	} catch (error) {
		for (const path of [root, database, `${database}-wal`, `${database}-shm`]) {
			await rm(path, { recursive: true, force: true });
		}
		throw error;
	}
	return true;
};
