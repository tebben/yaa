import { join } from "node:path";
import type { MachineFiles } from "../machine/machine.ts";

export type CopyFiles = (copy: {
	from: string;
	to: string;
	// Relative to both folders.
	paths: readonly string[];
	signal: AbortSignal;
	copied(path: string): void;
	kept(path: string): void;
}) => Promise<void>;

// Copies each path, links as links. What the target has already stays: git
// checked it out for the worktree's branch.
export const copyFilesOn =
	(filesAt: (dir: string) => MachineFiles): CopyFiles =>
	async ({ from, to, paths, signal, copied, kept }) => {
		// A worktree is on its main checkout's machine.
		const files = filesAt(to);
		for (const path of paths) {
			signal.throwIfAborted();
			const target = join(to, path);
			if ((await files.lstat(target)) !== undefined) {
				kept(path);
				continue;
			}
			await files.copy(join(from, path), target);
			copied(path);
		}
	};
