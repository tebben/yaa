import { randomBytes } from "node:crypto";
import { copyFile, mkdir, readdir, rm, stat } from "node:fs/promises";
import { basename, isAbsolute, join, relative, sep } from "node:path";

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
const list = async (dir: string): Promise<Listed[]> => {
	const found: Listed[] = [];
	const walk = async (at: string) => {
		for (const entry of await readdir(at, { withFileTypes: true })) {
			if (entry.name.startsWith(".")) continue;
			const path = join(at, entry.name);
			if (entry.isDirectory()) await walk(path);
			else if (entry.isFile()) {
				found.push({
					path: relative(dir, path),
					size: (await stat(path)).size,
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
// gives nothing away (docs/spec/05-agents-chat.md).
export const createArtifactStore = (dir: string) => ({
	// Copies the file or folder at `source`, which must be absolute; of a
	// folder, `entry` names the file that opens, index.html unless given.
	async keep(source: string, entry?: string): Promise<StoredArtifact> {
		if (!isAbsolute(source)) {
			throw new Error(`Give an absolute path, not ${source}`);
		}
		const found = await stat(source).catch(() => undefined);
		if (found === undefined) throw new Error(`${source} does not exist`);
		const folder = randomBytes(12).toString("hex");
		const target = join(dir, folder);
		if (found.isFile()) {
			tooLarge(found.size);
			await mkdir(target, { recursive: true });
			const file = basename(source);
			try {
				await copyFile(source, join(target, file));
			} catch (error) {
				await rm(target, { recursive: true, force: true });
				throw error;
			}
			return { folder, file };
		}
		if (!found.isDirectory()) throw new Error(`${source} is not a file`);
		const files = await list(source);
		const file = (entry ?? ENTRY).split(sep).join("/");
		if (!files.some(({ path }) => path.split(sep).join("/") === file)) {
			throw new Error(
				`The folder has no ${file}; name the file that opens with entry`,
			);
		}
		tooLarge(files.reduce((sum, { size }) => sum + size, 0));
		try {
			for (const { path } of files) {
				const to = join(target, path);
				await mkdir(join(to, ".."), { recursive: true });
				await copyFile(join(source, path), to);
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
});

export type ArtifactStore = ReturnType<typeof createArtifactStore>;
