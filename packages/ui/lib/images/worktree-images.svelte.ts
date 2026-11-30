import type { Disposable } from "@yaa/contracts/protocol";
import { type FileBytes, imageMime } from "@yaa/contracts/worktree-files";
import { SvelteMap } from "svelte/reactivity";
import { imageUrl } from "./image-url.ts";

// An image file as it shows, or why it does not.
export type WorktreeImage = { url: string } | { problem: string };

// What reading images needs of a view's files.
export type ImageFiles = {
	readBytes(path: string): Promise<FileBytes>;
	watch(listener: () => void): Disposable & { started(): Promise<void> };
};

const unreadable = {
	tooLarge: "This image is too large to show.",
	missing: "This file no longer exists.",
} as const;

const read = async (
	files: ImageFiles,
	path: string,
): Promise<WorktreeImage> => {
	const mime = imageMime(path);
	if (mime === undefined) return { problem: "Not a supported image." };
	try {
		const result = await files.readBytes(path);
		return result.kind === "bytes"
			? { url: imageUrl({ data: result.data, mime }) }
			: { problem: unreadable[result.kind] };
	} catch (error) {
		return {
			problem: error instanceof Error ? error.message : String(error),
		};
	}
};

// The image files of a worktree a view shows. Each is read as it comes on
// screen and again when files change; what was read stays, so an image that
// comes back shows at once. `failed` is told that changes are not seen.
export const createWorktreeImages = (
	files: ImageFiles,
	failed: (reason: unknown) => void,
) => {
	const images = new SvelteMap<string, WorktreeImage>();
	// How often each path is on screen.
	const shown = new Map<string, number>();
	// The latest read of each path; the answers to earlier ones are stale.
	const reads = new Map<string, number>();

	const load = async (path: string) => {
		const asked = (reads.get(path) ?? 0) + 1;
		reads.set(path, asked);
		const image = await read(files, path);
		if (reads.get(path) === asked) images.set(path, image);
	};

	files
		.watch(() => {
			for (const path of shown.keys()) void load(path);
		})
		.started()
		.catch(failed);

	return {
		// Undefined until the file is first read.
		get(path: string): WorktreeImage | undefined {
			return images.get(path);
		},
		// Keeps the image current until the returned function is called.
		show(path: string): () => void {
			shown.set(path, (shown.get(path) ?? 0) + 1);
			void load(path);
			return () => {
				const left = (shown.get(path) ?? 1) - 1;
				if (left > 0) shown.set(path, left);
				else shown.delete(path);
			};
		},
	};
};

export type WorktreeImages = ReturnType<typeof createWorktreeImages>;
