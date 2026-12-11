import {
	mkdtemp,
	readdir,
	readFile,
	rm,
	stat,
	writeFile,
} from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { isAbsolute, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { DirEntry, PluginContext } from "@yaa/plugin-api";

type UserFiles = PluginContext["userFiles"];

const resolved = (path: string) => {
	const full =
		path === "~" || path.startsWith("~/")
			? join(homedir(), path.slice(1))
			: path;
	if (!isAbsolute(full)) throw new Error(`Not an absolute path: ${path}`);
	return full;
};

const missing = (error: unknown) =>
	error instanceof Error &&
	"code" in error &&
	(error.code === "ENOENT" || error.code === "ENOTDIR");

const rows = (file: string, sql: string) => {
	const db = new DatabaseSync(file, { readOnly: true });
	try {
		return db.prepare(sql).all();
	} finally {
		db.close();
	}
};

// A plugin's read-only way to files outside the worktrees, such as an
// agent's own configuration or its database.
export const createUserFilesApi = (): UserFiles => ({
	async read(path) {
		try {
			return await readFile(resolved(path), "utf8");
		} catch (error) {
			if (missing(error)) return undefined;
			throw error;
		}
	},
	async query(path, sql) {
		const file = resolved(path);
		const found = await stat(file).then(
			() => true,
			(error: unknown) => {
				if (missing(error)) return false;
				throw error;
			},
		);
		return found ? rows(file, sql) : undefined;
	},
	async readDir(path) {
		try {
			const folder = resolved(path);
			const entries = await readdir(folder, { withFileTypes: true });
			// A link counts as what it points to, as skill folders often are.
			return Promise.all(
				entries.map(async (entry) => ({
					name: entry.name,
					folder: entry.isSymbolicLink()
						? await stat(join(folder, entry.name)).then(
								(target) => target.isDirectory(),
								() => false,
							)
						: entry.isDirectory(),
				})),
			);
		} catch (error) {
			if (missing(error)) return [];
			throw error;
		}
	},
});

// The same for the files of another machine, from how a file's bytes and a
// folder's entries are fetched from it. An SQLite file is copied here to be
// queried, without the journal beside it: what the agent has not yet written
// into the file itself is not seen.
export const userFilesOf = (remote: {
	bytes(path: string): Promise<Uint8Array | undefined>;
	entries(path: string): Promise<DirEntry[]>;
}): UserFiles => ({
	async read(path) {
		const bytes = await remote.bytes(path);
		return bytes === undefined
			? undefined
			: Buffer.from(bytes).toString("utf8");
	},
	async query(path, sql) {
		const bytes = await remote.bytes(path);
		if (bytes === undefined) return undefined;
		const folder = await mkdtemp(join(tmpdir(), "yaa-query-"));
		try {
			const file = join(folder, "copy.db");
			await writeFile(file, bytes);
			return rows(file, sql);
		} finally {
			await rm(folder, { recursive: true, force: true });
		}
	},
	readDir: (path) => remote.entries(path),
});
