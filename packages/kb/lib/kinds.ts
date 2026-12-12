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

// The kind of document a file is, by its extension; undefined for one the
// KB has no extractor for.
export const kindOf = (path: string): DocumentKind | undefined =>
	BY_EXTENSION[extname(path).toLowerCase()];
