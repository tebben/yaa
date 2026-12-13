import { errorMessage } from "@yaa/contracts/errors";
import type { DocumentChunk, KbDocument } from "@yaa/contracts/kb";
import { pageAt } from "../format.ts";
import type { Knowledge } from "./knowledge.svelte.ts";

// How far below the top of the scrolling view a page mark counts as the page
// being read.
const READING_LINE = 48;

const TABS = ["text", "passages", "history"] as const;
type DocumentTab = (typeof TABS)[number];

// An open document's tabs, its passages as stored, and its original page
// shown beside the text: the page being read, drawn by the KB.
export const createDocumentView = (knowledge: Knowledge) => {
	let tab = $state<DocumentTab>("text");
	let chunks = $state<DocumentChunk[] | undefined>(undefined);
	let original = $state(false);
	let page = $state(1);
	let image = $state<string | undefined>(undefined);
	let problem = $state<string | undefined>(undefined);
	let drawn = new Map<number, string>();
	let shownFor: KbDocument | undefined;

	const draw = async (document: KbDocument, next: number) => {
		page = next;
		const cached = drawn.get(next);
		image = cached;
		if (cached !== undefined) return;
		try {
			const url = await knowledge.pageImage(document.id, next);
			drawn.set(next, url);
			if (page === next) image = url;
			problem = undefined;
		} catch (error) {
			problem = errorMessage(error);
		}
	};

	return {
		get tab() {
			return tab;
		},
		get chunks() {
			return chunks;
		},
		get original() {
			return original;
		},
		get page() {
			return page;
		},
		get image() {
			return image;
		},
		get problem() {
			return problem;
		},
		// Reads what the open tab shows again, as the document changed.
		async load(document: KbDocument) {
			if (shownFor?.hash !== document.hash) drawn = new Map();
			shownFor = document;
			if (tab === "passages") chunks = await knowledge.chunks(document.id);
			if (original) await draw(document, page);
		},
		// A tab by its name, as the tab bar gives it.
		async showTab(document: KbDocument, name: string) {
			const next = TABS.find((known) => known === name);
			if (next === undefined) return;
			tab = next;
			if (next === "passages") chunks = await knowledge.chunks(document.id);
		},
		toggleOriginal(document: KbDocument) {
			original = !original;
			if (original) void draw(document, page);
		},
		showPage(document: KbDocument, next: number) {
			const last = document.pages ?? 1;
			const clamped = Math.max(1, Math.min(last, next));
			if (clamped !== page || image === undefined) void draw(document, clamped);
		},
		// Follows the text as it scrolls: the original shows the page whose
		// mark was passed last.
		follow(scroller: HTMLElement, document: () => KbDocument) {
			return (reader: HTMLElement) => {
				const onScroll = () => {
					if (!original) return;
					const top = scroller.getBoundingClientRect().top;
					const marks = [
						...reader.querySelectorAll<HTMLElement>("[data-page]"),
					].map((mark) => ({
						page: Number(mark.dataset["page"]),
						top: mark.getBoundingClientRect().top - top,
					}));
					const next = pageAt(marks, READING_LINE);
					if (next !== page) void draw(document(), next);
				};
				scroller.addEventListener("scroll", onScroll, { passive: true });
				return () => scroller.removeEventListener("scroll", onScroll);
			};
		},
	};
};

export type DocumentViewState = ReturnType<typeof createDocumentView>;
