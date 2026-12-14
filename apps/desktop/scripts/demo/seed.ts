// Fills a dev app's new data folder with the demo projects and their
// worktrees, made through core as the app would.
import { existsSync } from "node:fs";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { coreEvent } from "@yaa/contracts/core-events";
import { createGitService } from "@yaa/core/git";
import { createMachines, localMachine } from "@yaa/core/machine";
import { createProjects, createWorktrees } from "@yaa/core/projects";
import {
	createEventLog,
	createProjectConnectorStore,
	createUsageStore,
	openDatabase,
} from "@yaa/core/storage";
import { seedKnowledge } from "./knowledge.ts";
import { createRepository, pushTeammate } from "./repository.ts";
import { scenarios } from "./scenarios.ts";
import { createSecondRepository, QUIET, READY } from "./second-project.ts";
import { seedUsage } from "./usage.ts";

const addToDatabase = async (
	dataDir: string,
	root: string,
	repository: Awaited<ReturnType<typeof createRepository>>,
	second: string,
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
		const git = createGitService({ machineAt: () => localMachine });
		const projects = createProjects({
			db,
			git,
			home: homedir(),
			machines: createMachines({
				local: localMachine,
				listedHost: () => undefined,
			}),
		});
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
			machineAt: () => localMachine,
			claim: () => () => {},
			settings: () => ({
				"worktree.directory": worktreeFolder,
			}),
			// The seeded worktrees run no steps; ones made in the app do.
			steps: {
				setup: async () => ({}),
				teardown: async () => ({}),
				stop: async () => {},
			},
			onCreated: () => {},
			onRemoved: () => {},
		});
		// Worktrees start from main before the teammate's commits arrive.
		const made = [];
		for (const scenario of scenarios) {
			const result = await worktrees.create({
				project: added.project.id,
				branch: scenario.name,
				base: "main",
				issue: scenario.issue,
			});
			if ("problem" in result) throw new Error(result.problem);
			made.push({ scenario, worktree: result.worktree });
		}
		await pushTeammate(repository);
		// A checkout made outside yaa, on request 11's branch: Add existing
		// worktree lists it, and opening the request adds it.
		await git.shared(repository.project, [
			"worktree",
			"add",
			"--quiet",
			"--track",
			"-b",
			"feature/ideas",
			join(root, "outside", "feature-ideas"),
			"origin/feature/ideas",
		]);
		const usage = createUsageStore(db);
		const now = Date.now();
		const main = added.project.worktrees[0];
		if (main !== undefined) {
			seedUsage(usage, added.project.id, "main", main, now);
		}
		for (const { scenario, worktree } of made) {
			await scenario.prepare(worktree.path);
			seedUsage(usage, added.project.id, scenario.name, worktree, now);
			if (scenario.archived) {
				await worktrees.archive(worktree.id);
			} else if (scenario.removed) {
				const deleted = await worktrees.delete(worktree.id, true);
				if (deleted.problem !== undefined) {
					throw new Error(deleted.problem);
				}
			}
		}
		const other = await projects.add(second);
		if ("problem" in other) throw new Error(other.problem);
		const events = createEventLog(db, coreEvent);
		for (const branch of [READY.branch, QUIET]) {
			const result = await worktrees.create({
				project: other.project.id,
				branch,
				base: "main",
			});
			if ("problem" in result) throw new Error(result.problem);
			if (branch === READY.branch) {
				events.append({
					type: "worktree.done.set",
					worktree: result.worktree.id,
					done: true,
					reason: READY.reason,
				});
			}
		}
		await seedKnowledge(dataDir, projects.list());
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
		await addToDatabase(
			dataDir,
			root,
			await createRepository(root),
			await createSecondRepository(root),
		);
	} catch (error) {
		for (const path of [root, database, `${database}-wal`, `${database}-shm`]) {
			await rm(path, { recursive: true, force: true });
		}
		throw error;
	}
	return true;
};
