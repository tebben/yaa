import { extname } from "node:path";
import type { DocumentKind } from "@yaa/contracts/kb";

const BY_EXTENSION: Record<string, DocumentKind> = {
	".md": "markdown",
	".markdown": "markdown",
	".txt": "text",
	".text": "text",
	// Code and configuration files are text, which the viewer highlights.
	...Object.fromEntries(
		[
			".yaml",
			".yml",
			".json",
			".toml",
			".ini",
			".xml",
			".sql",
			".sh",
			".bash",
			".ts",
			".tsx",
			".js",
			".jsx",
			".mjs",
			".py",
			".go",
			".rs",
			".java",
			".kt",
			".rb",
			".php",
			".c",
			".h",
			".cpp",
			".cs",
			".swift",
			".lua",
			".css",
			".scss",
			".svelte",
			".vue",
			".tf",
			".nix",
		].map((extension) => [extension, "text" as const]),
	),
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

// The extension to give a copy of an original that has no file name, so the
// system opens it with an app for its kind.
const EXTENSION: Record<DocumentKind, string> = {
	markdown: ".md",
	issue: ".md",
	request: ".md",
	message: ".md",
	text: ".txt",
	html: ".html",
	pdf: ".pdf",
	image: ".png",
	file: "",
};

// A file name for a document's original: its own, or its title made safe
// with the extension of its kind.
export const originalName = (
	fileName: string | null,
	title: string,
	kind: DocumentKind,
): string => fileName ?? `${safeName(title).slice(0, 120)}${EXTENSION[kind]}`;

// Characters no file system takes in a name, control characters included,
// become dashes.
const UNSAFE = new Set('\\/:*?"<>|');
const safeName = (text: string): string =>
	[...text]
		.map((char) => (UNSAFE.has(char) || char.charCodeAt(0) < 32 ? "-" : char))
		.join("");
