import type { PDFDocumentProxy } from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

// A PDF opened to show: its pages' sizes, each page drawn on a canvas with
// a text layer to select and find in, and each page's text.
export type PdfFile = {
	readonly pages: number;
	// A page's size in CSS pixels at scale 1, as its first page is.
	size(page: number): Promise<{ width: number; height: number }>;
	// Draws the page at `scale` on the canvas, sharp on the screen's pixels,
	// and lays its text over it in `text`, as spans that select and that
	// `findIn` marks. Settles when both are done.
	draw(
		page: number,
		scale: number,
		canvas: HTMLCanvasElement,
		text: HTMLElement,
	): Promise<void>;
	// The page's text, as its text layer joins it.
	text(page: number): Promise<string>;
	close(): void;
};

// pdf.js loads when the first PDF opens; its worker is the app's own file,
// so it runs on the page's origin.
const pdfjs = async () => {
	const library = await import("pdfjs-dist");
	library.GlobalWorkerOptions.workerSrc = workerUrl;
	return library;
};

const pageText = (items: readonly unknown[]): string =>
	items
		.map((item) =>
			typeof item === "object" && item !== null && "str" in item
				? String(item.str) +
					("hasEOL" in item && item.hasEOL === true ? "\n" : "")
				: "",
		)
		.join("");

export const openPdf = async (bytes: Uint8Array): Promise<PdfFile> => {
	const library = await pdfjs();
	const pdf: PDFDocumentProxy = await library.getDocument({ data: bytes })
		.promise;
	return {
		pages: pdf.numPages,
		async size(page) {
			const viewport = (await pdf.getPage(page)).getViewport({ scale: 1 });
			return { width: viewport.width, height: viewport.height };
		},
		async draw(page, scale, canvas, text) {
			const proxy = await pdf.getPage(page);
			const viewport = proxy.getViewport({ scale });
			const ratio = window.devicePixelRatio || 1;
			canvas.width = Math.floor(viewport.width * ratio);
			canvas.height = Math.floor(viewport.height * ratio);
			await proxy.render({
				canvas,
				viewport,
				transform: ratio === 1 ? undefined : [ratio, 0, 0, ratio, 0, 0],
			}).promise;
			text.replaceChildren();
			text.style.setProperty("--total-scale-factor", String(scale));
			await new library.TextLayer({
				textContentSource: proxy.streamTextContent(),
				container: text,
				viewport,
			}).render();
		},
		async text(page) {
			const content = await (await pdf.getPage(page)).getTextContent();
			return pageText(content.items);
		},
		close: () => void pdf.loadingTask.destroy(),
	};
};
