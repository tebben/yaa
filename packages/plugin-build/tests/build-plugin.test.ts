import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { buildPlugin, builtFiles } from "../index.ts";

// A plugin whose UI loads one module when it is first needed.
const makePlugin = async (later: string) => {
	const dir = await mkdtemp(join(tmpdir(), "yaa-plugin-build-"));
	await mkdir(join(dir, "lib"));
	await writeFile(
		join(dir, "plugin.json"),
		JSON.stringify({ id: "lazy", version: "0.1.0", ui: "dist/ui.js" }),
	);
	await writeFile(
		join(dir, "ui.ts"),
		'export const later = () => import("./lib/later.ts");\n',
	);
	await writeFile(join(dir, "lib", "later.ts"), later);
	return dir;
};

const chunks = (dir: string) => readdir(join(dir, "dist", "chunks"));

describe("buildPlugin", () => {
	const dirs: string[] = [];
	afterEach(async () => {
		await Promise.all(
			dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })),
		);
	});

	it("writes what the UI imports later as a chunk the app copies", async () => {
		const dir = await makePlugin('export const text = "one";\n');
		dirs.push(dir);
		const manifest = await buildPlugin(dir);
		const [chunk, ...others] = await chunks(dir);
		expect(others).toEqual([]);
		expect(await builtFiles(dir, manifest)).toContain(
			join("dist", "chunks", chunk ?? ""),
		);
	});

	it("removes the chunks a rebuild replaced", async () => {
		const dir = await makePlugin('export const text = "one";\n');
		dirs.push(dir);
		await buildPlugin(dir);
		const before = await chunks(dir);
		await writeFile(
			join(dir, "lib", "later.ts"),
			'export const text = "two";\n',
		);
		await buildPlugin(dir);
		const after = await chunks(dir);
		expect(after).toHaveLength(1);
		expect(after).not.toEqual(before);
	});
});
