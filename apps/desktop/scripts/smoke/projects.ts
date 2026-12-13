// Projects and worktrees.
import { execFileSync } from "node:child_process";
import { access, mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { createGitService } from "@yaa/core/git";
import { createMachines, localMachine } from "@yaa/core/machine";
import { createProjects } from "@yaa/core/projects";
import { createProjectConnectorStore, openDatabase } from "@yaa/core/storage";
import type { Connection } from "../cdp.ts";
import { poll } from "./app.ts";
import {
	ARCHIVE,
	clickElement,
	DELETE,
	ENTER,
	ESCAPE,
	endDialog,
	NEW_WORKTREE,
	OPEN_PALETTE,
	PALETTE,
	press,
	SLASH,
	type,
	waitFor,
} from "./page.ts";
import { DOCK } from "./panels.ts";
import { runInTerminal } from "./terminal.ts";

// A repository with one commit on main, added as a project to the data
// folder the app is about to use, whose worktrees go into the data folder.
// Notifications are off, so a run never shows them on the desktop it runs on.
// Its steps copy an ignored file into a new worktree, write the worktree's
// index beside it, and copy that out again on teardown.
export const addRepo = async (dataDir: string, dir: string) => {
	await writeFile(
		join(dataDir, "settings.json"),
		JSON.stringify({
			"worktree.directory": join(dataDir, "worktrees"),
			"notifications.enabled": false,
		}),
	);
	await mkdir(dir);
	const git = (...args: string[]) =>
		execFileSync("git", ["-C", dir, ...args], { stdio: "ignore" });
	git("init", "--initial-branch=main");
	git("config", "user.name", "yaa");
	git("config", "user.email", "yaa@localhost");
	git(
		"-c",
		"user.name=yaa",
		"-c",
		"user.email=yaa@localhost",
		"commit",
		"--allow-empty",
		"--message=start",
	);
	await writeFile(join(dir, ".git", "info", "exclude"), ".env*\n.yaa\n");
	await writeFile(join(dir, ".env"), "SMOKE=1\n");
	await mkdir(join(dir, ".yaa"));
	await writeFile(
		join(dir, ".yaa", "worktree.json"),
		JSON.stringify({
			copy: [".env"],
			setup: [
				'cat .env > .env.setup && echo "$YAA_WORKTREE_INDEX" >> .env.setup',
			],
			teardown: [`cp .env.setup '${join(dataDir, "teardown")}'`],
		}),
	);
	const db = openDatabase(join(dataDir, "yaa.db"));
	const projects = createProjects({
		machines: createMachines({
			local: localMachine,
			listedHost: () => undefined,
		}),
		db,
		git: createGitService({ machineAt: () => localMachine }),
		home: homedir(),
	});
	const added = await projects.add(dir);
	if (!("problem" in added)) {
		createProjectConnectorStore(db).set(added.project.id, {
			sourceControl: "fake-connector",
			issueTracker: "fake-connector",
			config: {},
		});
	}
	db.close();
	if ("problem" in added) throw new Error(added.problem);
};

export const MENU = `document.querySelector('nav[aria-label="Projects"]')`;
export const SEARCH = `document.querySelector('input[aria-label="Search projects"]')`;

export const menuButton = (text: string) =>
	`[...${MENU}.querySelectorAll("button")].find((button) => button.textContent.includes(${JSON.stringify(text)}))`;

// Opens the main checkout from the left menu, which shows its dock.
export const openMain = async (page: Connection) => {
	await clickElement(page, menuButton("main"));
	await waitFor(page, `(${DOCK})?.querySelector('[aria-label="Files"]')`);
};

// Opens the project's overview, searches the tree, and opens the main
// checkout, which shows the dock.
export const openProject = async (page: Connection) => {
	await clickElement(page, menuButton("repo"));
	const overview = `document.querySelector('[aria-label="Project overview"]')`;
	await waitFor(page, overview);
	await waitFor(
		page,
		`["Worktrees", "Usage", "Git graph"].every((title) => [...(${overview}).querySelectorAll(".dv-tab")].some((tab) => tab.textContent.trim() === title))`,
	);
	await waitFor(
		page,
		`(${overview}).textContent.includes("main") && ((${overview}).querySelector('[aria-label="Commit graph"]')?.textContent.includes("All branches") ?? false)`,
	);
	await press(page, SLASH);
	await waitFor(page, `document.activeElement === ${SEARCH}`);
	await type(page, "zzz");
	await waitFor(page, `${MENU}.textContent.includes("Nothing matches")`);
	await press(page, ESCAPE);
	await waitFor(
		page,
		`${SEARCH} === null && ${MENU}.textContent.includes("main")`,
	);
	await clickElement(page, menuButton("main"));
	await waitFor(page, `document.querySelector('[aria-label="Views"]')`);
	await waitFor(page, `(${DOCK})?.querySelector('[aria-label="Files"]')`);
	await press(page, { key: "k", code: "KeyK", keyCode: 75, text: "k" });
	await waitFor(
		page,
		`${MENU}.contains(document.activeElement) && !document.activeElement?.hasAttribute("aria-current")`,
	);
	await clickElement(page, `(${DOCK}).querySelector('[aria-label="Files"]')`);
	await waitFor(page, `(${DOCK})?.contains(document.activeElement)`);
	await press(page, { key: "h", code: "KeyH", keyCode: 72, modifiers: 2 });
	await waitFor(
		page,
		`document.activeElement === ${MENU}.querySelector('button[aria-current]')`,
	);
};

export const HEADER = `document.querySelector("header")`;

// Creates a worktree from the palette, which opens its grid.
export const createWorktree = async (page: Connection, branch: string) => {
	await press(page, NEW_WORKTREE);
	await waitFor(
		page,
		`document.querySelector('[role="dialog"][aria-label="New worktree"]')`,
	);
	await type(page, branch);
	await waitFor(
		page,
		`document.querySelector('[role="option"]')?.textContent.includes("${branch}")`,
	);
	await press(page, ENTER);
	await waitFor(page, `${HEADER}.textContent.includes("${branch}")`);
};

// A new worktree is set up, archived and restored, then deleted, which
// removes its folder and branch and opens the main checkout again.
export const createArchiveAndDeleteWorktree = async (
	page: Connection,
	dataDir: string,
) => {
	await createWorktree(page, "1-smoke");
	const folder = join(dataDir, "worktrees", "repo", "1-smoke");
	await poll("the worktree's setup", async () =>
		(await readFile(join(folder, ".env.setup"), "utf8").catch(() => "")) ===
		"SMOKE=1\n1\n"
			? true
			: undefined,
	);
	// The setup ran in a terminal, which hands over to a shell in the worktree.
	await waitFor(
		page,
		`(${DOCK})?.querySelectorAll('[role="tablist"][aria-label="Terminals"] [role="tab"]').length >= 1 && [...(${DOCK}).querySelectorAll('[role="tablist"][aria-label="Terminals"] [role="tab"]')].every((tab) => tab.textContent.trim() !== "setup")`,
	);
	// The folder's name: Git's bash on Windows writes the path its own way.
	await runInTerminal(
		page,
		'basename "$PWD"',
		join(dataDir, "setup-pwd"),
		"1-smoke\n",
	);
	// The dialog knows what deleting would lose once its Delete card is ready.
	const ask = async () => {
		await press(page, OPEN_PALETTE);
		await waitFor(page, PALETTE);
		await type(page, "Archive or delete worktree");
		await press(page, ENTER);
		await waitFor(
			page,
			`${endDialog("1-smoke")}?.textContent.includes("Can't be undone")`,
		);
	};
	// Archived, it folds away under the project, which shows its overview, and
	// is restored from the palette.
	await ask();
	await press(page, ARCHIVE);
	await waitFor(
		page,
		`${HEADER}.textContent.includes("Overview") && ${MENU}.textContent.includes("Archived") && !${MENU}.textContent.includes("1-smoke")`,
	);
	await press(page, OPEN_PALETTE);
	await waitFor(page, PALETTE);
	await type(page, "Restore archived worktree");
	await press(page, ENTER);
	await waitFor(
		page,
		`document.querySelector('[role="option"]')?.textContent.includes("1-smoke")`,
	);
	await press(page, ENTER);
	await waitFor(page, `${HEADER}.textContent.includes("1-smoke")`);
	await ask();
	await press(page, DELETE);
	await waitFor(
		page,
		`${HEADER}.textContent.includes("Overview") && !${MENU}.textContent.includes("1-smoke")`,
	);
	// The overview shows; the main checkout opens again for what follows.
	await openMain(page);
	await access(join(dataDir, "teardown"));
	await access(folder).then(
		() => {
			throw new Error(`${folder} is still there after deleting`);
		},
		() => undefined,
	);
};
