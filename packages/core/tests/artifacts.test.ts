import {
	mkdir,
	mkdtemp,
	readdir,
	readFile,
	rm,
	writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AgentEvent } from "@yaa/contracts/agent-events";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createArtifactStore, createArtifacts } from "../artifacts.ts";
import { localMachine } from "../machine.ts";

let dir = "";
let stored = "";
let made = "";
const root = "/work/repo";

beforeEach(async () => {
	dir = await mkdtemp(join(tmpdir(), "yaa-artifacts-"));
	stored = join(dir, "stored");
	made = join(dir, "made");
	await mkdir(made);
});

afterEach(() => rm(dir, { recursive: true, force: true }));

const chatWith = (events: AgentEvent[]) =>
	createArtifacts({
		store: createArtifactStore(stored, localMachine.files),
		chat: () => ({ events, root }),
		add: (_id, event) => events.push(event),
		folders: () =>
			events.flatMap((event) =>
				event.type === "artifact" ? [event.folder] : [],
			),
	});

describe("artifacts", () => {
	it("keeps a copy of each version, so a later change leaves it as it was", async () => {
		const events: AgentEvent[] = [];
		const artifacts = chatWith(events);
		const page = join(made, "page.html");
		await writeFile(page, "one");
		const first = await artifacts.publish("c", { path: page, title: "Page" });
		await writeFile(page, "two");
		const second = await artifacts.publish("c", { path: page, title: "Page" });
		expect([first.id, first.version, second.version]).toEqual([
			second.id,
			1,
			2,
		]);
		expect(await readFile(join(stored, first.folder, first.file), "utf8")).toBe(
			"one",
		);
		expect(artifacts.list("c")).toEqual([second]);
	});

	it("serializes concurrent publishes of the same path", async () => {
		const events: AgentEvent[] = [];
		const artifacts = chatWith(events);
		const page = join(made, "page.html");
		await writeFile(page, "one");
		const [first, second] = await Promise.all([
			artifacts.publish("c", { path: page, title: "Page" }),
			artifacts.publish("c", { path: page, title: "Page" }),
		]);
		expect([first.id, first.version, second.id, second.version]).toEqual([
			second.id,
			1,
			second.id,
			2,
		]);
	});

	it("never sweeps beside a publish", async () => {
		const events: AgentEvent[] = [];
		let releaseKeep: (() => void) | undefined;
		let keepStarted: (() => void) | undefined;
		const started = new Promise<void>((resolve) => {
			keepStarted = resolve;
		});
		let swept = false;
		const artifacts = createArtifacts({
			store: {
				async keep() {
					keepStarted?.();
					await new Promise<void>((resolve) => {
						releaseKeep = resolve;
					});
					return { folder: "0".repeat(24), file: "page.html" };
				},
				async sweep() {
					swept = true;
				},
			},
			chat: () => ({ events, root }),
			add: (_id, event) => events.push(event),
			folders: () => [],
		});
		const page = join(made, "page.html");
		await writeFile(page, "one");
		const publishing = artifacts.publish("c", { path: page, title: "Page" });
		await started;
		const sweeping = artifacts.sweep();
		expect(swept).toBe(false);
		releaseKeep?.();
		await publishing;
		await sweeping;
		expect(swept).toBe(true);
	});

	it("copies a folder without its hidden files and opens its entry", async () => {
		const site = join(made, "site");
		await mkdir(join(site, ".git"), { recursive: true });
		await writeFile(join(site, ".git", "HEAD"), "x");
		await writeFile(join(site, "index.html"), "<p>");
		await writeFile(join(site, "style.css"), "p{}");
		const artifact = await chatWith([]).publish("c", {
			path: site,
			title: "Site",
		});
		expect(artifact.file).toBe("index.html");
		expect((await readdir(join(stored, artifact.folder))).sort()).toEqual([
			"index.html",
			"style.css",
		]);
		await expect(
			chatWith([]).publish("c", { path: site, title: "Site", entry: "a.html" }),
		).rejects.toThrow("no a.html");
	});

	it("keeps only a file the agent wrote outside the worktree", async () => {
		const report = join(made, "report.html");
		await writeFile(report, "<p>");
		const events: AgentEvent[] = [
			{
				type: "tool.end",
				toolCallId: "t",
				status: "completed",
				output: [{ type: "diff", path: report, newText: "<p>" }],
			},
		];
		const artifacts = chatWith(events);
		await expect(artifacts.keep("c", join(made, "other"))).rejects.toThrow(
			"did not write",
		);
		const kept = await artifacts.keep("c", report);
		expect(kept.title).toBe("report.html");
		await expect(artifacts.keep("c", report)).rejects.toThrow("did not write");
	});

	it("deletes the copies no chat holds", async () => {
		const events: AgentEvent[] = [];
		const artifacts = chatWith(events);
		const file = join(made, "a.png");
		await writeFile(file, "png");
		const artifact = await artifacts.publish("c", { path: file, title: "A" });
		await mkdir(join(stored, "f".repeat(24)));
		await artifacts.sweep();
		expect(await readdir(stored)).toEqual([artifact.folder]);
	});
});
