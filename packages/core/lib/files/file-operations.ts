import { createHash } from "node:crypto";
import { basename, dirname, join, relative, sep } from "node:path";
import type {
	DirEntry,
	FileBytes,
	FileContent,
	FileWrite,
} from "@yaa/contracts/worktree-files";
import type { MachineFiles } from "../machine/machine.ts";

const REFUSED: ReadonlySet<string> = new Set(["", ".", "..", ".git"]);

// The names of a path in a worktree. Refused: one that is not made of plain
// names, and one in `.git`.
export const worktreePathNames = (path: string): string[] => {
	const names = path.split("/");
	if (names.some((name) => REFUSED.has(name.toLowerCase()))) {
		throw new Error(`Not a path in the worktree: ${path}`);
	}
	return names;
};

// `name`, or, when it is taken, the first of `name copy`, `name copy 2`, …
// that is not, with a file's extension kept at the end, as VS Code names
// what it pastes.
export const freeName = (
	name: string,
	folder: boolean,
	taken: ReadonlySet<string>,
): string => {
	if (!taken.has(name)) return name;
	const dot = folder ? -1 : name.lastIndexOf(".");
	const [stem, extension] =
		dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ""];
	for (let count = 1; ; count += 1) {
		const candidate = `${stem} copy${count === 1 ? "" : ` ${count}`}${extension}`;
		if (!taken.has(candidate)) return candidate;
	}
};

// Larger files are not opened as text.
export const MAX_TEXT_BYTES = 10 * 1024 * 1024;
const MAX_FILE_BYTES = 10 * 1024 * 1024;

const versionOf = (bytes: Uint8Array) =>
	createHash("sha256").update(bytes).digest("hex");

// A byte order mark stays in the text, so writing it back keeps it.
const utf8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

// A file's bytes as text with its version, or binary when they are not UTF-8
// or hold a zero byte.
export const textContent = (bytes: Uint8Array): FileContent => {
	if (bytes.includes(0)) return { kind: "binary" };
	try {
		return {
			kind: "text",
			text: utf8.decode(bytes),
			version: versionOf(bytes),
		};
	} catch {
		return { kind: "binary" };
	}
};

// Reading and changing the files of a worktree at `root`, by their path in
// it, given the files of the machine that holds it.
const worktreeFilesOn = (files: MachineFiles) => {
	const exists = async (path: string) =>
		(await files.lstat(path)) !== undefined;

	// The real folder of `path`, or of the nearest folder above it that exists.
	const nearestReal = async (path: string): Promise<string> =>
		(await files.realpath(path)) ?? nearestReal(dirname(path));

	const realRoot = async (root: string) => {
		const real = await files.realpath(root);
		if (real === undefined) throw new Error(`${root} is not there`);
		return real;
	};

	// The absolute path of a path inside the worktree at `root`. Refused as
	// `worktreePathNames` refuses, and one whose folder a link leads out of
	// the worktree. The last name may itself be a link, which is then what
	// the caller moves or removes.
	const inside = async (root: string, path: string): Promise<string> => {
		const target = join(root, ...worktreePathNames(path));
		const real = await realRoot(root);
		const parent = await nearestReal(dirname(target));
		if (parent !== real && !parent.startsWith(real + sep)) {
			throw new Error(`${path} leads out of the worktree`);
		}
		return target;
	};

	// A file to read or write. Following a link must not leave the worktree.
	const fileInside = async (root: string, path: string): Promise<string> => {
		const target = await inside(root, path);
		if ((await files.lstat(target))?.kind !== "link") return target;
		const real = await realRoot(root);
		const pointed = await files.realpath(target);
		// Writing through a link to nothing would make a file wherever it
		// points.
		if (pointed === undefined) throw new Error(`${path} is a link to nothing`);
		if (!pointed.startsWith(real + sep)) {
			throw new Error(`${path} leads out of the worktree`);
		}
		// Checked as a path of its own, so a link cannot reach into `.git`.
		return inside(real, relative(real, pointed).split(sep).join("/"));
	};

	// The bytes of a file no larger than `limit`.
	const fileBytes = async (
		root: string,
		path: string,
		limit: number,
	): Promise<Buffer | "missing" | "tooLarge"> => {
		const target = await fileInside(root, path);
		const found = await files.stat(target);
		if (found === undefined) return "missing";
		// Reading a pipe or a device would never end.
		if (found.kind !== "file") throw new Error(`${path} is not a file`);
		if (found.size > limit) return "tooLarge";
		return (await files.read(target)) ?? "missing";
	};

	const readFolder = async (
		root: string,
		path: string,
	): Promise<DirEntry[]> => {
		let folder = root;
		if (path !== "") {
			folder = await inside(root, path);
			// A link may lead anywhere; reading it would follow it.
			if ((await files.lstat(folder))?.kind === "link") {
				throw new Error(`${path} is a link, not a folder`);
			}
		}
		const entries = await files.list(folder);
		if (entries === undefined) throw new Error(`${path} is not there`);
		return entries
			.filter(({ name }) => name !== ".git")
			.map(({ name, kind }) => ({ name, folder: kind === "folder" }));
	};

	return {
		// Whether anything is at the path.
		exists: async (root: string, path: string) =>
			exists(await inside(root, path)),

		async readBytes(root: string, path: string): Promise<FileBytes> {
			const bytes = await fileBytes(root, path, MAX_FILE_BYTES);
			if (typeof bytes === "string") return { kind: bytes };
			if (bytes.length > MAX_FILE_BYTES) return { kind: "tooLarge" };
			return { kind: "bytes", data: bytes.toString("base64") };
		},

		async readText(root: string, path: string): Promise<FileContent> {
			const bytes = await fileBytes(root, path, MAX_TEXT_BYTES);
			return typeof bytes === "string" ? { kind: bytes } : textContent(bytes);
		},

		// Writes over the file at `version`, or makes it when `version` is null
		// and it is not there. The file keeps its mode, and a link stays a link.
		async writeText(
			root: string,
			path: string,
			text: string,
			version: string | null,
		): Promise<FileWrite> {
			const target = await fileInside(root, path);
			const current = await files.read(target);
			const found = current === undefined ? null : versionOf(current);
			if (found !== version) return { kind: "changed", version: found };
			const bytes = Buffer.from(text, "utf8");
			if (current === undefined) await files.makeFolder(dirname(target));
			await files.write(target, bytes, { exclusive: current === undefined });
			return { kind: "written", version: versionOf(bytes) };
		},

		readFolder,

		// Makes an empty file, or a folder when the path ends with `/`.
		async createPath(root: string, path: string): Promise<void> {
			const folder = path.endsWith("/");
			const target = await inside(root, folder ? path.slice(0, -1) : path);
			if (await exists(target)) throw new Error(`${path} exists already`);
			await files.makeFolder(folder ? target : dirname(target));
			if (!folder) {
				await files.write(target, new Uint8Array(), { exclusive: true });
			}
		},

		async renamePath(root: string, from: string, to: string): Promise<void> {
			const source = await inside(root, from);
			const target = await inside(root, to);
			// rename would replace a file that is there.
			if (await exists(target)) throw new Error(`${to} exists already`);
			await files.makeFolder(dirname(target));
			await files.rename(source, target);
		},

		// Copies files and folders, by their absolute paths on the worktree's
		// machine, into the folder at `folder`, each under a name not taken
		// there (`freeName`). The paths they got, in order.
		async copyInto(
			root: string,
			folder: string,
			sources: readonly string[],
		): Promise<string[]> {
			const taken = new Set(
				(await readFolder(root, folder)).map(({ name }) => name),
			);
			const copied: string[] = [];
			for (const source of sources) {
				const found = await files.lstat(source);
				if (found === undefined) throw new Error(`${source} is not there`);
				const name = freeName(basename(source), found.kind === "folder", taken);
				taken.add(name);
				const path = folder === "" ? name : `${folder}/${name}`;
				await files.copy(source, await inside(root, path));
				copied.push(path);
			}
			return copied;
		},

		// The absolute path to show in the system's file manager: the
		// worktree's folder for the empty path, or what is inside it.
		revealedPath: (root: string, path: string): Promise<string> =>
			path === "" ? Promise.resolve(root) : inside(root, path),

		async removePath(root: string, path: string): Promise<void> {
			await files.remove(await inside(root, path));
		},
	};
};

// The same, for worktrees on any machine: `filesAt` tells the files of the
// one a worktree's root is on.
export const createWorktreeFiles = (
	filesAt: (root: string) => MachineFiles,
) => {
	type On = ReturnType<typeof worktreeFilesOn>;
	const on = (root: string) => worktreeFilesOn(filesAt(root));
	const files: On = {
		exists: (root, path) => on(root).exists(root, path),
		readBytes: (root, path) => on(root).readBytes(root, path),
		readText: (root, path) => on(root).readText(root, path),
		writeText: (root, path, text, version) =>
			on(root).writeText(root, path, text, version),
		readFolder: (root, path) => on(root).readFolder(root, path),
		createPath: (root, path) => on(root).createPath(root, path),
		renamePath: (root, from, to) => on(root).renamePath(root, from, to),
		copyInto: (root, folder, sources) =>
			on(root).copyInto(root, folder, sources),
		revealedPath: (root, path) => on(root).revealedPath(root, path),
		removePath: (root, path) => on(root).removePath(root, path),
	};
	return files;
};

export type WorktreeFiles = ReturnType<typeof createWorktreeFiles>;
