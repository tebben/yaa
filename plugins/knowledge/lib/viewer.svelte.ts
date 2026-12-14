import { kbFileUrl } from "@yaa/contracts/app-urls";
import type { DocumentContent } from "@yaa/contracts/kb";
import { createFind } from "./find.svelte.ts";
import { domFinder } from "./finder.svelte.ts";
import { createPdfView } from "./pdf-view.svelte.ts";

// How a document shows: as its original, or as the text the knowledge base
// read from it; Markdown also as its source.
export type ViewMode = "original" | "text" | "source";

// The views a kind offers, the first its default, as the View menu lists
// them; none for a kind with one view.
export const viewModes = (
	kind: DocumentContent["document"]["kind"],
): { value: ViewMode; label: string }[] => {
	if (kind === "pdf")
		return [
			{ value: "original", label: "Original" },
			{ value: "text", label: "Text" },
		];
	if (kind === "image")
		return [
			{ value: "original", label: "Image" },
			{ value: "text", label: "Text" },
		];
	if (kind === "markdown")
		return [
			{ value: "original", label: "Formatted" },
			{ value: "source", label: "Source" },
		];
	return [];
};

// The viewer of one document (docs/spec/16-knowledge-base.md, Viewer): its
// original's address, a PDF's pages, the view picked and the find bar,
// which searches whatever the view shows.
export const createViewer = (content: DocumentContent, page: number | null) => {
	const { document } = content;
	const url = kbFileUrl(document.hash);
	const pdf = document.kind === "pdf" ? createPdfView(url, page) : undefined;
	let mode = $state<ViewMode>("original");
	let body = $state<HTMLElement | undefined>(undefined);
	const dom = domFinder(() => body);
	const find = createFind(() =>
		pdf !== undefined && mode === "original" ? pdf.finder : dom,
	);
	let text = $state<string | undefined>(undefined);
	let problem = $state<string | undefined>(undefined);
	// Markdown and code show the file itself, read once.
	const fetched = document.kind === "markdown" || document.kind === "text";
	if (fetched) {
		void fetch(url)
			.then(async (response) => {
				if (!response.ok)
					throw new Error(
						`The original could not be read (${response.status}).`,
					);
				text = await response.text();
			})
			.catch((error: unknown) => {
				problem = error instanceof Error ? error.message : String(error);
			});
	}
	return {
		url,
		pdf,
		find,
		get modes() {
			return viewModes(document.kind);
		},
		get mode() {
			return mode;
		},
		set mode(next: ViewMode) {
			find.close();
			mode = next;
		},
		// The file's text, for Markdown and code; undefined while it is read.
		get text() {
			return text;
		},
		get problem() {
			return problem ?? pdf?.problem;
		},
		// Whether the view has drawn what find searches.
		get ready() {
			return pdf !== undefined && mode === "original"
				? pdf.ready
				: body !== undefined && (fetched === false || text !== undefined);
		},
		// Where the view draws, for the find bar.
		body: (element: HTMLElement) => {
			body = element;
			return () => {
				body = undefined;
			};
		},
		dispose() {
			find.close();
			pdf?.dispose();
		},
	};
};

export type Viewer = ReturnType<typeof createViewer>;
