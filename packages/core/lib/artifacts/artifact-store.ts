import { randomBytes } from "node:crypto";
import { mkdir, readdir, rm, writeFile } from "node:fs/promises";
import { basename, isAbsolute, join, relative, sep } from "node:path";
import type { MachineFiles } from "../machine/machine.ts";

// The most a published artifact may take, so a slip such as publishing a
// home folder fails instead of filling the disk.
const MAX_BYTES = 50 * 1024 * 1024;
const MAX_FILES = 500;
const ENTRY = "index.html";

export type StoredArtifact = { folder: string; file: string };

// A file of a folder to copy, relative to it.
type Listed = { path: string; size: number };

// The regular files under `dir`, relative to it, leaving out links, which
// could point anywhere, and hidden files and folders such as .git.
const list = async (source: MachineFiles, dir: string): Promise<Listed[]> => {
	const found: Listed[] = [];
	const walk = async (at: string) => {
		for (const entry of (await source.list(at)) ?? []) {
			if (entry.name.startsWith(".")) continue;
			const path = join(at, entry.name);
			if (entry.kind === "folder") await walk(path);
			else if (entry.kind === "file") {
				found.push({
					path: relative(dir, path),
					size: (await source.stat(path))?.size ?? 0,
				});
			}
			if (found.length > MAX_FILES) {
				throw new Error(
					`The folder has more than ${MAX_FILES} files; publish a smaller one`,
				);
			}
		}
	};
	await walk(dir);
	return found;
};

const tooLarge = (bytes: number) => {
	if (bytes > MAX_BYTES) {
		throw new Error(
			`The artifact is larger than ${MAX_BYTES / 1024 / 1024} MB`,
		);
	}
};

// The copies core keeps of what agents publish, one folder per version under
// `dir`, named at random so that its name, the host the app reads it from,
// gives nothing away (docs/spec/05-agents-chat.md). `source` is the files of
// the machine the agents write on.
export const createArtifactStore = (dir: string, source: MachineFiles) => {
	const copy = async (from: string, to: string) => {
		const bytes = await source.read(from);
		if (bytes === undefined) throw new Error(`${from} does not exist`);
		await writeFile(to, bytes);
	};
	return {
		// Copies the file or folder at `path` on that machine, which must be absolute; of a
		// folder, `entry` names the file that opens, index.html unless given.
		async keep(path: string, entry?: string): Promise<StoredArtifact> {
			if (!isAbsolute(path)) {
				throw new Error(`Give an absolute path, not ${path}`);
			}
			const found = await source.stat(path).catch(() => undefined);
			if (found === undefined) throw new Error(`${path} does not exist`);
			const folder = randomBytes(12).toString("hex");
			const target = join(dir, folder);
			if (found.kind === "file") {
				tooLarge(found.size);
				await mkdir(target, { recursive: true });
				const file = basename(path);
				try {
					await copy(path, join(target, file));
				} catch (error) {
					await rm(target, { recursive: true, force: true });
					throw error;
				}
				return { folder, file };
			}
			if (found.kind !== "folder") throw new Error(`${path} is not a file`);
			const files = await list(source, path);
			const file = (entry ?? ENTRY).split(sep).join("/");
			if (!files.some((one) => one.path.split(sep).join("/") === file)) {
				throw new Error(
					`The folder has no ${file}; name the file that opens with entry`,
				);
			}
			tooLarge(files.reduce((sum, { size }) => sum + size, 0));
			try {
				for (const one of files) {
					const to = join(target, one.path);
					await mkdir(join(to, ".."), { recursive: true });
					await copy(join(path, one.path), to);
				}
			} catch (error) {
				await rm(target, { recursive: true, force: true });
				throw error;
			}
			return { folder, file };
		},
		// Deletes every stored folder not in `kept`, such as those of chats gone
		// with their worktree.
		async sweep(kept: ReadonlySet<string>) {
			const folders = await readdir(dir).catch(() => []);
			await Promise.all(
				folders
					.filter((folder) => !kept.has(folder))
					.map((folder) =>
						rm(join(dir, folder), { recursive: true, force: true }),
					),
			);
		},
	};
};

export type ArtifactStore = ReturnType<typeof createArtifactStore>;
