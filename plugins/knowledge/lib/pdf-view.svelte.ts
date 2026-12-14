import { errorMessage } from "@yaa/contracts/errors";
import { openPdf, type PdfFile } from "@yaa/ui/pdf";
import { tick } from "svelte";
import type { Attachment } from "svelte/attachments";
import { countIn, findRanges, markRanges } from "./find-ranges.svelte.ts";
import type { Finder } from "./finder.svelte.ts";

type Size = { width: number; height: number };
// The widest a page is drawn, so a 4K screen keeps it readable.
const MAX_PAGE = 900;
// The room around a page, each side.
const MARGIN = 24;
// How far below the top of the view a page counts as the one being read.
const READING_LINE = 64;

// A PDF in the viewer (docs/spec/16-knowledge-base.md, Viewer): every page
// at the view's width, drawn as it comes into sight with a text layer to
// select and find in, the page being read, and going to a page.
export const createPdfView = (url: string, start: number | null) => {
	let file = $state.raw<PdfFile | undefined>(undefined);
	let sizes = $state.raw<Size[]>([]);
	let problem = $state<string | undefined>(undefined);
	let page = $state(start ?? 1);
	let width = $state(0);
	let scroller: HTMLElement | undefined;
	const pages = new Map<
		number,
		{
			element: HTMLElement;
			canvas: HTMLCanvasElement;
			text: HTMLElement;
			scale: number;
			drawing?: Promise<void>;
		}
	>();
	let matches: { page: number; nth: number }[] = [];
	let query = "";
	let current = -1;

	const scale = (at: number) => {
		const size = sizes[at - 1];
		if (size === undefined || width === 0) return 1;
		return Math.min(MAX_PAGE, width - MARGIN * 2) / size.width;
	};

	const draw = (at: number) => {
		const shown = pages.get(at);
		if (file === undefined || shown === undefined) return Promise.resolve();
		const next = scale(at);
		if (shown.scale === next && shown.drawing !== undefined)
			return shown.drawing;
		shown.scale = next;
		shown.drawing = file
			.draw(at, next, shown.canvas, shown.text)
			.then(() => mark());
		return shown.drawing;
	};

	// Marks the matches in the pages drawn, the current one apart.
	const mark = () => {
		if (query === "") return;
		const all: Range[] = [];
		let focus: Range | undefined;
		const want = matches[current];
		for (const [at, shown] of pages) {
			const found = findRanges(shown.text, query);
			all.push(...found);
			if (want?.page === at)
				focus = found[Math.min(want.nth, found.length - 1)];
		}
		markRanges(all, focus);
	};

	const goTo = (at: number, behavior: ScrollBehavior = "auto") => {
		page = Math.max(1, Math.min(sizes.length, at));
		pages.get(page)?.element.scrollIntoView({ block: "start", behavior });
	};

	void (async () => {
		try {
			const response = await fetch(url);
			if (!response.ok)
				throw new Error(`The original could not be read (${response.status}).`);
			const opened = await openPdf(
				new Uint8Array(await response.arrayBuffer()),
			);
			const first = await opened.size(1);
			const all: Size[] = [];
			for (let at = 1; at <= opened.pages; at += 1)
				all.push(at === 1 ? first : await opened.size(at));
			file = opened;
			sizes = all;
			await tick();
			goTo(page);
		} catch (error) {
			problem = errorMessage(error);
		}
	})();

	const finder: Finder = {
		async search(text) {
			query = text;
			matches = [];
			current = -1;
			if (file === undefined || text.trim() === "") {
				markRanges([], undefined);
				return 0;
			}
			for (let at = 1; at <= file.pages; at += 1) {
				const found = countIn(await file.text(at), text);
				for (let nth = 0; nth < found; nth += 1)
					matches.push({ page: at, nth });
			}
			current = matches.length > 0 ? 0 : -1;
			mark();
			return matches.length;
		},
		async show(index) {
			const match = matches[index];
			if (match === undefined) return;
			current = index;
			goTo(match.page);
			await draw(match.page);
			mark();
			const focus = CSS.highlights.get("kb-find-current");
			const range = focus?.values().next().value;
			if (range instanceof Range)
				range.startContainer.parentElement?.scrollIntoView({ block: "center" });
		},
		first(at) {
			return Math.max(
				0,
				matches.findIndex((match) => match.page >= at),
			);
		},
		clear() {
			query = "";
			matches = [];
			current = -1;
			markRanges([], undefined);
		},
	};

	return {
		get problem() {
			return problem;
		},
		get pages() {
			return sizes.length;
		},
		// Whether the file is open, so find can read its pages.
		get ready() {
			return file !== undefined;
		},
		// The page numbers, 1 to the last.
		get numbers() {
			return sizes.map((_, index) => index + 1);
		},
		get page() {
			return page;
		},
		// A page's box, as tall as the page at the view's width.
		box(at: number) {
			const size = sizes[at - 1] ?? { width: 1, height: 1.3 };
			const factor = scale(at);
			return { width: size.width * factor, height: size.height * factor };
		},
		goTo,
		finder,
		// The scrolling view: its width sets the scale; scrolling sets the
		// page being read.
		view: ((element) => {
			scroller = element;
			const resize = new ResizeObserver(() => {
				width = element.clientWidth;
				for (const at of pages.keys()) void draw(at);
			});
			resize.observe(element);
			const scrolled = () => {
				const top = element.getBoundingClientRect().top + READING_LINE;
				let reading = 1;
				for (const [at, shown] of pages) {
					if (shown.element.getBoundingClientRect().top <= top && at > reading)
						reading = at;
				}
				page = reading;
			};
			element.addEventListener("scroll", scrolled, { passive: true });
			return () => {
				resize.disconnect();
				element.removeEventListener("scroll", scrolled);
				scroller = undefined;
			};
		}) satisfies Attachment<HTMLElement>,
		// A page: drawn once it comes near the view.
		pageOf:
			(at: number): Attachment<HTMLElement> =>
			(element) => {
				const canvas = element.querySelector("canvas");
				const text = element.querySelector<HTMLElement>(".textLayer");
				if (canvas === null || text === null) return;
				pages.set(at, { element, canvas, text, scale: 0 });
				const observer = new IntersectionObserver(
					(entries) => {
						if (entries.some((entry) => entry.isIntersecting)) void draw(at);
					},
					{ root: scroller ?? null, rootMargin: "100% 0px" },
				);
				observer.observe(element);
				return () => {
					observer.disconnect();
					pages.delete(at);
				};
			},
		dispose() {
			file?.close();
			finder.clear();
		},
	};
};

export type PdfView = ReturnType<typeof createPdfView>;
