import type { Dirent, Stats } from "node:fs";
import {
	cp,
	lstat,
	mkdir,
	readdir,
	readFile,
	realpath,
	rename,
	rm,
	stat,
	writeFile,
} from "node:fs/promises";
import type { FileKind, FileStat, MachineFiles } from "./machine.ts";

// Undefined for what is not there.
const found = <T>(reading: Promise<T>): Promise<T | undefined> =>
	reading.catch((error: unknown) => {
		if (error instanceof Error && "code" in error && error.code === "ENOENT")
			return undefined;
		throw error;
	});

const kindOf = (entry: Stats | Dirent): FileKind =>
	entry.isSymbolicLink()
		? "link"
		: entry.isDirectory()
			? "folder"
			: entry.isFile()
				? "file"
				: "other";

const statOf = (stats: Stats | undefined): FileStat | undefined =>
	stats && { kind: kindOf(stats), size: stats.size, mtimeMs: stats.mtimeMs };

export const localFiles: MachineFiles = {
	stat: async (path) => statOf(await found(stat(path))),
	lstat: async (path) => statOf(await found(lstat(path))),
	realpath: (path) => found(realpath(path)),
	read: (path) => found(readFile(path)),
	write: (path, bytes, { exclusive = false } = {}) =>
		writeFile(path, bytes, { flag: exclusive ? "wx" : "w" }),
	async makeFolder(path) {
		await mkdir(path, { recursive: true });
	},
	list: async (path) =>
		(await found(readdir(path, { withFileTypes: true })))?.map((entry) => ({
			name: entry.name,
			kind: kindOf(entry),
		})),
	rename,
	remove: (path) => rm(path, { recursive: true }),
	copy: (from, to) => cp(from, to, { recursive: true, verbatimSymlinks: true }),
};
