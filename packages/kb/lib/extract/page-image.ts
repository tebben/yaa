import { createCanvas, loadImage } from "@napi-rs/canvas";
import type { DocumentKind } from "@yaa/contracts/kb";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

// The longest side a page is drawn at for OCR: about 200 dpi for A4, and
// what LightOnOCR was trained on.
export const LONGEST_SIDE = 1540;

const fit = (width: number, height: number) =>
	Math.min(1, LONGEST_SIDE / Math.max(width, height));

// One page of a document as a PNG for an OCR model: a PDF page drawn with
// pdf.js, or an image scaled down to fit.
export const pageImage = async (
	kind: DocumentKind,
	bytes: Uint8Array,
	page: number,
): Promise<Uint8Array> => {
	if (kind === "image") {
		const image = await loadImage(Buffer.from(bytes));
		const scale = fit(image.width, image.height);
		const canvas = createCanvas(
			Math.round(image.width * scale),
			Math.round(image.height * scale),
		);
		canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
		return canvas.encode("png");
	}
	if (kind !== "pdf")
		throw new Error(`A ${kind} document has no pages to draw`);
	const task = getDocument({ data: bytes.slice(), verbosity: 0 });
	try {
		const pdf = await task.promise;
		const drawn = await pdf.getPage(page);
		const unit = drawn.getViewport({ scale: 1 });
		const viewport = drawn.getViewport({
			scale: LONGEST_SIDE / Math.max(unit.width, unit.height),
		});
		const canvas = createCanvas(
			Math.ceil(viewport.width),
			Math.ceil(viewport.height),
		);
		await drawn.render({ canvas, viewport }).promise;
		return canvas.encode("png");
	} finally {
		await task.destroy();
	}
};
