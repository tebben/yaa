// A review: started on a branch with the fake agent, whose turn writes
// findings and a summary with the review tools, then sent to be fixed. The
// fake agent's verification leaves the spec finding open the first time,
// so the panel's way out of a fix that was not confirmed is used too.
import { execFileSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { type Connection, evaluate } from "../cdp.ts";
import { CHAT, FOOTER, SETTLED } from "./chat.ts";
import { editorTab } from "./editor.ts";
import {
	ARCHIVE,
	click,
	clickElement,
	ENTER,
	endDialog,
	OPEN_PALETTE,
	PALETTE,
	press,
	type,
	waitFor,
} from "./page.ts";
import { DOCK } from "./panels.ts";
import {
	createWorktree,
	HEADER,
	MENU,
	menuButton,
	openMain,
} from "./projects.ts";

const REVIEW = `(${DOCK}).querySelector('[aria-label="Review"]')`;
const SPEC = "The reference's last point is not done";
const STANDARDS = "Say why at the top";

// A button of the visible review panel; other worktrees' are hidden.
const reviewButton = (name: string) =>
	`[...${REVIEW}.querySelectorAll("button")].find((button) => button.textContent.trim() === ${JSON.stringify(name)})`;

const run = async (page: Connection, command: string) => {
	await press(page, OPEN_PALETTE);
	await waitFor(page, PALETTE);
	await type(page, command);
	await press(page, ENTER);
};

// A row button in the visible review panel whose text includes `title`.
const reviewRow = (title: string) =>
	`[...${REVIEW}.querySelectorAll("button[data-annotation]")].find((button) => button.textContent.includes(${JSON.stringify(title)}))`;

// An item of the review panel's open menu.
const menuItem = (name: string) =>
	`[...document.querySelectorAll('[role^="menuitem"]')].find((item) => item.textContent.includes(${JSON.stringify(name)}))`;

const pickFakeAgentAndStart = async (page: Connection) => {
	// The references the branch read adds go above the picker and move it,
	// which would close its menu before the click on an option lands.
	await waitFor(
		page,
		`${REVIEW}?.textContent.includes("Check against") && !${REVIEW}.textContent.includes("Reading the branch")`,
	);
	await clickElement(
		page,
		`${REVIEW}.querySelector('button[aria-label="Agent"]')`,
	);
	const fake = `[...document.querySelectorAll('[role="option"]')].find((option) => option.textContent.includes("Fake agent"))`;
	await clickElement(page, fake);
	await waitFor(
		page,
		`${REVIEW}.querySelector('button[aria-label="Agent"]').textContent.includes("Fake agent")`,
	).catch(async (error: unknown) => {
		const state = await evaluate(
			page,
			`"The picker shows " + ${REVIEW}.querySelector('button[aria-label="Agent"]').textContent.trim() + "; options: " + [...document.querySelectorAll('[role="option"]')].map((option) => option.textContent.trim() + (option.getAttribute("aria-selected") === "true" ? " (selected)" : "")).join(", ")`,
			z.string(),
		);
		throw new Error(`${String(error)}\n${state}`);
	});
	await clickElement(page, reviewButton("Start review"));
	await waitFor(
		page,
		`${REVIEW}.textContent.includes(${JSON.stringify(SPEC)}) && ${REVIEW}.textContent.includes(${JSON.stringify(STANDARDS)}) && ${REVIEW}.textContent.includes("Needs changes")`,
	);
	await waitFor(page, SETTLED);
};

const archiveWorktree = async (page: Connection, branch: string) => {
	await run(page, "Archive or delete worktree");
	await waitFor(page, endDialog(branch));
	await press(page, ARCHIVE);
	await waitFor(
		page,
		`${HEADER}.textContent.includes("Overview") && !${MENU}.textContent.includes(${JSON.stringify(branch)})`,
	);
	await openMain(page);
};

// Leaves the main checkout open, the review worktrees archived.
export const useReview = async (page: Connection, dataDir: string) => {
	await createWorktree(page, "3-review");
	const dir = join(dataDir, "worktrees", "repo", "3-review");
	await writeFile(join(dir, "review-smoke.ts"), "export const review = 1;\n");
	const git = (cwd: string, ...args: string[]) =>
		execFileSync("git", ["-C", cwd, ...args], { stdio: "ignore" });
	git(dir, "add", "review-smoke.ts");
	git(
		dir,
		"-c",
		"user.name=yaa",
		"-c",
		"user.email=yaa@localhost",
		"commit",
		"--message=feat: review me",
	);

	await run(page, "Start a review of this branch");
	await pickFakeAgentAndStart(page);

	// Open the report in the editor's read view.
	await run(page, "Open the review's report");
	await waitFor(page, editorTab("Review report"));

	// Hold a chat turn at its permission request. Review and chat must share
	// the queue, including cancellation before a fix is dispatched.
	await clickElement(
		page,
		`${REVIEW}.querySelector('[aria-label="Show the review\\'s chat"]')`,
	);
	await clickElement(page, CHAT);
	await type(page, "/edit");
	await press(page, ENTER);
	await waitFor(page, `${FOOTER}.textContent.includes("Needs attention")`);
	await clickElement(page, reviewRow(SPEC));
	await clickElement(page, reviewButton("Fix"));
	await waitFor(
		page,
		`${REVIEW}.textContent.includes("Queued: Fix 1 finding")`,
	);
	await clickElement(
		page,
		`${REVIEW}.querySelector('[aria-label="Cancel Fix 1 finding"]')`,
	);
	await waitFor(
		page,
		`!${REVIEW}.textContent.includes("Queued: Fix 1 finding")`,
	);
	await waitFor(
		page,
		`${REVIEW}.textContent.includes(${JSON.stringify(SPEC)})`,
	);

	await clickElement(
		page,
		`${REVIEW}.querySelector('[aria-label="More review actions"]')`,
	);
	await clickElement(page, menuItem("Fix all open findings"));
	await clickElement(page, reviewButton("Fix 2 findings"));
	await waitFor(
		page,
		`${REVIEW}.textContent.includes("Queued: Fix 2 findings")`,
	);
	for (let index = 0; index < 2; index++) {
		await clickElement(page, CHAT);
		await type(page, "/markdown");
		await press(page, ENTER);
	}
	await waitFor(page, `(${DOCK}).querySelectorAll("div.queued").length === 3`);
	await click(page, "Allow");
	await click(page, "Skip all");
	await waitFor(
		page,
		`${REVIEW}.textContent.includes("1 fix was not confirmed")`,
	);
	await clickElement(page, reviewButton("Verify again"));
	await waitFor(page, `${REVIEW}.textContent.includes("All findings handled")`);
	await waitFor(page, SETTLED);
	await waitFor(
		page,
		`!(${DOCK}).textContent.includes("A turn is already running") && !(${DOCK}).querySelector(".queued")`,
	);

	await archiveWorktree(page, "3-review");

	// Exit check: review someone else's request from the overview, dismiss one
	// finding, ask about another, and publish to the fake connector.
	const repo = join(dataDir, "repo");
	const bare = join(dataDir, "origin.git");
	await mkdir(bare);
	git(bare, "init", "--bare");
	git(repo, "remote", "add", "origin", bare);
	git(repo, "push", "origin", "main");
	// Ann's request is made in a clone of her own: the main checkout stays on
	// main, so yaa never lists it on the request's branch.
	const ann = join(dataDir, "ann");
	git(dataDir, "clone", "--quiet", "--branch", "main", bare, ann);
	git(ann, "checkout", "-b", "feature/ideas");
	await writeFile(join(ann, "ideas.ts"), "export const ideas = 1;\n");
	git(ann, "add", "ideas.ts");
	git(
		ann,
		"-c",
		"user.name=ann",
		"-c",
		"user.email=ann@localhost",
		"commit",
		"--message=docs: capture ideas",
	);
	git(ann, "push", "origin", "HEAD:refs/heads/feature/ideas");
	git(ann, "push", "origin", "HEAD:refs/pull/11/head");

	await clickElement(page, menuButton("repo"));
	const overview = `document.querySelector('[aria-label="Project overview"]')`;
	await waitFor(page, overview);
	await run(page, "Go to Pull requests panel");
	await clickElement(
		page,
		`(${overview}).querySelector('button[aria-label="Review #11"]')`,
	);
	await waitFor(page, `${HEADER}.textContent.includes("feature/ideas")`);
	await pickFakeAgentAndStart(page);

	// Dismiss the first finding.
	await clickElement(page, reviewRow(SPEC));
	await clickElement(page, reviewButton("Dismiss"));
	await waitFor(
		page,
		`!${REVIEW}.textContent.includes(${JSON.stringify(SPEC)})`,
	);

	// Ask about the second finding and wait for the agent's reply in its thread.
	await clickElement(page, reviewRow(STANDARDS));
	const askField = `${REVIEW}.querySelector('textarea[aria-label="Note for the agent"]')`;
	await clickElement(page, askField);
	await type(page, "Why?");
	await press(page, ENTER);
	await waitFor(
		page,
		`${REVIEW}.textContent.includes("Because the reference asks for it, in its last point.")`,
	);
	await waitFor(page, SETTLED);

	// Publish the remaining finding to the fake connector.
	await clickElement(page, reviewButton("Publish review"));
	const form = `${REVIEW}.querySelector('form[aria-label="Publish"]')`;
	await waitFor(page, form);
	await clickElement(page, reviewRow(STANDARDS));
	await clickElement(
		page,
		`[...(${form}).querySelectorAll("button")].find((button) => button.textContent.trim() === "Publish review")`,
	);
	await waitFor(
		page,
		`!(${form}) && !${REVIEW}.textContent.includes(${JSON.stringify(STANDARDS)})`,
	);

	await archiveWorktree(page, "feature/ideas");
};
