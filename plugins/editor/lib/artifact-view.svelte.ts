import { artifactKind, artifactUrl } from "@yaa/contracts/artifacts";
import { errorMessage } from "@yaa/contracts/errors";
import { type EditorTarget, imageMime } from "@yaa/contracts/worktree-files";
import { artifactMarkdown } from "./artifact-markdown.ts";

type ArtifactTarget = Extract<EditorTarget, { kind: "artifact" }>;

// The most text the read view takes, as the editor opens no larger file.
const MAX_TEXT = 2 * 1024 * 1024;

const base64 = (bytes: Uint8Array) => {
	let binary = "";
	for (let at = 0; at < bytes.length; at += 0x8000) {
		binary += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
	}
	return btoa(binary);
};

const read = async (url: string) => {
	const response = await fetch(url);
	if (!response.ok) throw new Error("This artifact is no longer stored.");
	return response;
};

// The artifact on screen, read from where core stores it
// (docs/spec/05-agents-chat.md): its URL, and the Markdown that shows it
// when it is text. Call while the component sets up.
export const createArtifactView = (
	target: () => ArtifactTarget | undefined,
) => {
	const shown = $derived(target());
	const kind = $derived(shown && artifactKind(shown.file));
	const url = $derived(shown && artifactUrl(shown.folder, shown.file));
	let loaded = $state.raw<
		{ url: string; markdown: string } | { url: string; problem: string }
	>();

	$effect(() => {
		const file = shown?.file;
		const from = url;
		if (
			file === undefined ||
			from === undefined ||
			(kind !== "markdown" && kind !== "diagram" && kind !== "text")
		) {
			return;
		}
		let current = true;
		read(from)
			.then(async (response) => {
				const size = Number(response.headers.get("Content-Length"));
				if (size > MAX_TEXT) throw new Error("This file is too large to show.");
				const text = await response.text();
				if (text.includes("\0")) throw new Error("This file is not text.");
				return artifactMarkdown(kind, file, text);
			})
			.then(
				(markdown) => {
					if (current) loaded = { url: from, markdown };
				},
				(error: unknown) => {
					if (current) loaded = { url: from, problem: errorMessage(error) };
				},
			);
		return () => {
			current = false;
		};
	});

	const now = $derived(loaded?.url === url ? loaded : undefined);

	return {
		get target() {
			return shown;
		},
		get kind() {
			return kind;
		},
		get url() {
			return url;
		},
		get markdown() {
			return now !== undefined && "markdown" in now ? now.markdown : undefined;
		},
		get problem() {
			return now !== undefined && "problem" in now ? now.problem : undefined;
		},
		// An image a Markdown artifact shows, from the folder it was published
		// with.
		async readImage(path: string) {
			const mime = imageMime(path);
			if (shown === undefined || mime === undefined) {
				throw new Error("Unsupported image type");
			}
			const response = await read(artifactUrl(shown.folder, path));
			return {
				data: base64(new Uint8Array(await response.arrayBuffer())),
				mime,
			};
		},
	};
};

export type ArtifactView = ReturnType<typeof createArtifactView>;
