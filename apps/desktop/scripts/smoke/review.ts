// A review: started on a branch with the fake agent, whose turn writes
// findings and a summary with the review tools, then sent to be fixed.
import { execFileSync } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Connection } from "../cdp.ts";
import { FOOTER } from "./chat.ts";
import {
	clickElement,
	ENTER,
	OPEN_PALETTE,
	PALETTE,
	press,
	type,
	waitFor,
} from "./page.ts";
import { DOCK } from "./panels.ts";
import { createWorktree, HEADER, MENU } from "./projects.ts";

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

// Leaves the main checkout open, the review's worktree settled.
export const useReview = async (page: Connection, dataDir: string) => {
	await createWorktree(page, "3 review");
	const dir = join(dataDir, "worktrees", "repo", "3-review");
	await writeFile(join(dir, "review-smoke.ts"), "export const review = 1;\n");
	const git = (...args: string[]) =>
		execFileSync("git", ["-C", dir, ...args], { stdio: "ignore" });
	git("add", "review-smoke.ts");
	git(
		"-c",
		"user.name=yaa",
		"-c",
		"user.email=yaa@localhost",
		"commit",
		"--message=feat: review me",
	);

	await run(page, "Start a review of this branch");
	await waitFor(page, `${REVIEW}?.textContent.includes("Check against")`);
	await clickElement(
		page,
		`${REVIEW}.querySelector('button[aria-label="Agent"]')`,
	);
	const fake = `[...document.querySelectorAll('[role="option"]')].find((option) => option.textContent.includes("Fake agent"))`;
	await clickElement(page, fake);
	await waitFor(
		page,
		`${REVIEW}.querySelector('button[aria-label="Agent"]').textContent.includes("Fake agent")`,
	);
	await clickElement(page, reviewButton("Start review"));
	await waitFor(
		page,
		`${REVIEW}.textContent.includes(${JSON.stringify(SPEC)}) && ${REVIEW}.textContent.includes(${JSON.stringify(STANDARDS)}) && ${REVIEW}.textContent.includes("Needs changes")`,
	);
	await waitFor(page, `${FOOTER}.textContent.includes("Idle")`);

	// Fixed, they leave the open ones the list shows.
	await clickElement(page, reviewButton("Send 2 to fix"));
	await waitFor(
		page,
		`!${REVIEW}.textContent.includes(${JSON.stringify(SPEC)}) && !${REVIEW}.textContent.includes(${JSON.stringify(STANDARDS)})`,
	);
	await waitFor(page, `${FOOTER}.textContent.includes("Idle")`);

	await run(page, "Finish worktree");
	await waitFor(
		page,
		`document.querySelector('[role="dialog"][aria-label="Finish 3-review"]')`,
	);
	await type(page, "Settle");
	await press(page, ENTER);
	await waitFor(
		page,
		`${HEADER}.textContent.includes("main") && !${MENU}.textContent.includes("3-review")`,
	);
};
