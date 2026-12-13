// The smoke test: runs the built app in dev mode and drives its window over
// the DevTools protocol (docs/decisions/0022-smoke-test.md). It is four
// scenarios, each in a process of its own with a fresh data folder and a
// repository added as a project beforehand (the system's folder picker cannot
// be driven). They run side by side as far as the CPUs allow, else one after
// another; CI runs each in a job of its own, listed in check.yml
// (smoke/scenarios.ts):
// - workbench: the project's overview, search and main checkout, the leader
//   menu, the Git panel, a worktree created and deleted, panels placed by the
//   palette, settings, the files panel, the editor with vim keys and quick
//   open, flash jump, the markdown preview, views, and the hello plugin's
//   command and a user's plugin built, run and hot-reloaded;
// - terminal: commands in two terminals that keep Ctrl W and survive a
//   reload, its normal mode giving Space to the leader menu, and text search
//   from it opening a match in the editor;
// - review: the fake agent's turn with the worktree's state following it, a
//   slash command's markdown reply opening a file, annotations on a file and a
//   diff sent to the chat, and a review whose findings are fixed;
// - switching: a second worktree streaming a long reply beside the main
//   checkout, keys and the switcher switching between them, navigation
//   history, and restarts that bring both worktrees' tabs, terminals and chat
//   back.
// Each prints what passed and its timings against the targets in
// docs/spec/12-stack-packaging.md; a run fails only when a step fails. Run
// `pnpm run smoke`, which builds first, or `pnpm run smoke:package <program>`
// to run a packaged app; `--scenario <name>` runs only that one, and may be
// given more than once.
import { spawn } from "node:child_process";
import { once } from "node:events";
import { availableParallelism } from "node:os";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { chosen, program } from "./smoke/options.ts";
import { scenarios } from "./smoke/scenarios.ts";

const names = chosen.length > 0 ? chosen : Object.keys(scenarios);
const unknown = names.filter((name) => !(name in scenarios));
if (unknown.length > 0) {
	throw new Error(
		`No scenario ${unknown.join(", ")}; there are ${Object.keys(scenarios).join(", ")}`,
	);
}

const width = Math.max(...names.map((name) => name.length));
const started = Date.now();
const seconds = (since: number) =>
	`${((Date.now() - since) / 1000).toFixed(1)} s`;

// Runs a scenario, printing its lines as they come, each named; resolves with
// whether it passed and its timing lines.
const runScenario = async (name: string) => {
	const begun = Date.now();
	const child = spawn(
		process.execPath,
		[
			fileURLToPath(new URL("./smoke/run-scenario.ts", import.meta.url)),
			...(program === undefined ? [] : [program]),
			"--scenario",
			name,
		],
		{ stdio: ["ignore", "pipe", "pipe"] },
	);
	const timings: string[] = [];
	const label = `[${name.padEnd(width)}]`;
	for (const stream of [child.stdout, child.stderr]) {
		createInterface({ input: stream }).on("line", (line) => {
			console.log(`${label} ${line}`);
			if (line.includes(" (target ")) timings.push(line);
		});
	}
	const [code] = await once(child, "close");
	return { name, passed: code === 0, timings, time: seconds(begun) };
};

// A scenario's app keeps about four CPUs busy at its peaks. Run side by side
// on fewer, they slow each other and the timings no longer measure the app.
const CPUS_PER_SCENARIO = 4;
const slots = Math.max(
	1,
	Math.floor(availableParallelism() / CPUS_PER_SCENARIO),
);
const queue = [...names];
const results: Awaited<ReturnType<typeof runScenario>>[] = [];
await Promise.all(
	Array.from({ length: Math.min(slots, names.length) }, async () => {
		for (let name = queue.shift(); name; name = queue.shift()) {
			results.push(await runScenario(name));
		}
	}),
);
results.sort((a, b) => names.indexOf(a.name) - names.indexOf(b.name));
console.log("");
for (const { name, passed, timings, time } of results) {
	console.log(`${name}: ${passed ? "passed" : "FAILED"} after ${time}`);
	for (const line of timings) console.log(`  ${line}`);
}
const failed = results.filter(({ passed }) => !passed);
if (failed.length > 0) {
	console.error(
		`Smoke test failed: ${failed.map(({ name }) => name).join(", ")}.`,
	);
	process.exit(1);
}
console.log(`Smoke test passed in ${seconds(started)}.`);
