import { extname } from "node:path";
import type { DocumentKind } from "@yaa/contracts/kb";

const BY_EXTENSION: Record<string, DocumentKind> = {
	".md": "markdown",
	".markdown": "markdown",
	".txt": "text",
	".text": "text",
	".html": "html",
	".htm": "html",
	".pdf": "pdf",
	".png": "image",
	".jpg": "image",
	".jpeg": "image",
	".webp": "image",
};

// The kind of document a file is, by its extension: one the KB reads, or
// `file` for one of `plugins`, the extensions plugins' extractors read;
// undefined for one nothing reads.
export const kindOf = (
	path: string,
	plugins: ReadonlySet<string>,
): DocumentKind | undefined => {
	const extension = extname(path).toLowerCase();
	return (
		BY_EXTENSION[extension] ?? (plugins.has(extension) ? "file" : undefined)
	);
};
