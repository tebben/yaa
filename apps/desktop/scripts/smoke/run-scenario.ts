// Runs one scenario of the smoke test in a process of its own:
// `run-scenario.ts [program] --scenario <name>`. smoke.ts starts one for
// each scenario.
import { once } from "node:events";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import { evaluate } from "../cdp.ts";
import { type App, launch, quit, running } from "./app.ts";
import { closeFirstRunCheck } from "./doctor.ts";
import { chosen } from "./options.ts";
import { addRepo, openProject } from "./projects.ts";
import { scenarios } from "./scenarios.ts";

const [name] = chosen;
const scenario = name === undefined ? undefined : scenarios[name];
if (name === undefined || scenario === undefined || chosen.length !== 1) {
	throw new Error(`Name one scenario: ${Object.keys(scenarios).join(", ")}`);
}

const dataDir = await mkdtemp(join(tmpdir(), `yaa-smoke-${name}-`));
const logFile = join(dataDir, "logs", "yaa.log");
const repo = join(dataDir, "repo");
// Where a failed scenario leaves a picture of its window, which CI keeps.
const FAILURES = join(import.meta.dirname, "..", "..", "smoke-failures");
const screenshot = z.object({ data: z.string() });
let shown: App | undefined;
try {
	await addRepo(dataDir, repo);
	await scenario.prepare?.(dataDir, repo);
	const app = await launch(dataDir);
	shown = app;
	console.log("The app started.");
	await closeFirstRunCheck(app.page);
	console.log("The first start's environment check listed git.");
	await openProject(app.page);
	console.log("The project's overview, search and main checkout opened.");
	const left = await scenario.run({
		app,
		dataDir,
		repo,
		logFile,
		say: (text) => console.log(text),
	});
	if (left !== undefined) await quit(left);
	console.log("Passed.");
} catch (error) {
	console.error(await readFile(logFile, "utf8").catch(() => "No log file."));
	if (shown !== undefined) {
		const picture = join(FAILURES, `${name}.png`);
		await shown.page
			.send("Page.captureScreenshot")
			.then(async (taken) => {
				await mkdir(FAILURES, { recursive: true });
				await writeFile(
					picture,
					Buffer.from(screenshot.parse(taken).data, "base64"),
				);
				console.error(`The window as it failed: ${picture}`);
			})
			.catch((why: unknown) =>
				console.error(`No picture of the window: ${String(why)}`),
			);
		// What a picture from CI may not be at hand for: the shown terminal's text.
		await evaluate(
			shown.page,
			`[...document.querySelectorAll(".xterm-screen")].filter((screen) => screen.offsetParent !== null).map((screen) => [...screen.children].map((child) => child.tagName + "." + child.className).join(" ") + "\\n" + [...(screen.querySelector(".xterm-rows")?.children ?? [])].map((row) => row.textContent.trimEnd()).join("\\n").trim()).join("\\n---\\n")`,
			z.string(),
		)
			.then((text) => console.error(`The terminals showed:\n${text}`))
			.catch(() => undefined);
	}
	throw error;
} finally {
	if (running && running.exitCode === null && running.signalCode === null) {
		const exited = once(running, "exit");
		running.kill();
		await exited;
	}
	// On Windows a file still open, as the core that outlives a killed app
	// keeps its worktrees' folders, cannot be removed: retried a while, and
	// left behind after that, so a failure's own error is what the run says.
	await rm(dataDir, {
		recursive: true,
		force: true,
		maxRetries: 10,
		retryDelay: 500,
	}).catch((error: unknown) =>
		console.error(`Could not remove ${dataDir}: ${String(error)}`),
	);
}
