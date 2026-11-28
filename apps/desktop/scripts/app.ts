// Drives a running dev app over the DevTools protocol, for looking at what it
// shows without writing a client each time. Start the app with
// `pnpm run dev --remote-debugging-port=0`, then:
//
//   pnpm run app screenshot shot.png
//   pnpm run app eval 'document.title'
//   pnpm run app key ctrl+shift+p
//   pnpm run app type 'some text'
//
// It finds the app of this worktree's dev instance; `--data-dir=<folder>`
// names another, such as one started with `--user-data-dir`.
import { readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { appOrigin } from "@yaa/contracts/app-urls";
import { devInstance } from "@yaa/contracts/dev-instance";
import { z } from "zod";
import { connect, evaluate } from "./cdp.ts";
import { keyOf } from "./key.ts";
import { press, type } from "./smoke/page.ts";

const USAGE = "Usage: pnpm run app <screenshot|eval|key|type> <argument>";
const TIMEOUT_MS = 20_000;

const { values, positionals } = parseArgs({
	allowPositionals: true,
	options: { "data-dir": { type: "string" } },
});
const [command, argument] = positionals;
if (command === undefined || argument === undefined) throw new Error(USAGE);
// pnpm runs the script in the package's folder; paths are the caller's.
const from = process.env["INIT_CWD"] ?? process.cwd();
const dataDir = resolve(
	from,
	values["data-dir"] ??
		join(
			process.env["XDG_CONFIG_HOME"] ?? join(homedir(), ".config"),
			devInstance(process.env["YAA_WORKTREE_INDEX"]).name,
		),
);
const [port] = (
	await readFile(join(dataDir, "DevToolsActivePort"), "utf8").catch(() => {
		throw new Error(
			`No DevTools port in ${dataDir}: start the app with pnpm run dev --remote-debugging-port=0`,
		);
	})
).split("\n");

const targets = z
	.array(
		z.object({
			type: z.string(),
			url: z.string(),
			webSocketDebuggerUrl: z.string(),
		}),
	)
	.parse(await (await fetch(`http://127.0.0.1:${port}/json/list`)).json());
// The app's window: the built renderer, or the Vite server's page.
const target = targets.find(
	({ type, url }) =>
		type === "page" &&
		(url.startsWith(appOrigin) || url.startsWith("http://localhost:")),
);
if (target === undefined) throw new Error("The app has no window yet");
const page = await connect(target.webSocketDebuggerUrl, TIMEOUT_MS);
try {
	if (command === "screenshot") {
		const { data } = z
			.object({ data: z.string() })
			.parse(await page.send("Page.captureScreenshot", { format: "png" }));
		await writeFile(resolve(from, argument), Buffer.from(data, "base64"));
	} else if (command === "eval") {
		console.log(await evaluate(page, argument, z.unknown()));
	} else if (command === "key") {
		await press(page, keyOf(argument));
	} else if (command === "type") {
		await type(page, argument);
	} else throw new Error(USAGE);
} finally {
	page.close();
}
