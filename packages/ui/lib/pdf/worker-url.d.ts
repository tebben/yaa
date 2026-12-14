// The bundler gives the worker's file as a URL of the app's own.
declare module "pdfjs-dist/build/pdf.worker.min.mjs?url" {
	const url: string;
	export default url;
}
