// pdf.js ships no types for its worker module; the KB only hands its
// handler back to pdf.js (pdfjs.ts).
declare module "pdfjs-dist/legacy/build/pdf.worker.mjs" {
	export const WorkerMessageHandler: unknown;
}
