import type { DocumentKind, FolderScan, KbDocument } from "@yaa/contracts/kb";

// How many rows a space's table shows at a time.
export const PAGE_SIZE = 50;

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const WEEK = 7 * DAY;

// How long ago something was added, as the table's Added column says it:
// now, 5m, 2h, 3d, 1w, 4mo, 2y.
export const age = (at: number, now: number): string => {
	const ms = Math.max(0, now - at);
	if (ms < MINUTE) return "now";
	if (ms < HOUR) return `${Math.floor(ms / MINUTE)}m`;
	if (ms < DAY) return `${Math.floor(ms / HOUR)}h`;
	if (ms < WEEK) return `${Math.floor(ms / DAY)}d`;
	if (ms < 30 * DAY) return `${Math.floor(ms / WEEK)}w`;
	if (ms < 365 * DAY) return `${Math.floor(ms / (30 * DAY))}mo`;
	return `${Math.floor(ms / (365 * DAY))}y`;
};

// A document as the table names it: its file's name, else its title.
export const documentName = (
	document: Pick<KbDocument, "fileName" | "title">,
): string => document.fileName ?? document.title;

const extensionOf = (name: string | null): string => {
	if (name === null) return "";
	const dot = name.lastIndexOf(".");
	return dot <= 0 ? "" : name.slice(dot).toLowerCase();
};

// What a file is called by its extension, where its kind says too little,
// as for code and configuration read as text.
const BY_EXTENSION: Readonly<Record<string, string>> = {
	".yaml": "YAML",
	".yml": "YAML",
	".json": "JSON",
	".toml": "TOML",
	".ini": "INI",
	".xml": "XML",
	".sql": "SQL",
	".sh": "Shell",
	".bash": "Shell",
	".ts": "TypeScript",
	".tsx": "TypeScript",
	".js": "JavaScript",
	".jsx": "JavaScript",
	".mjs": "JavaScript",
	".py": "Python",
	".go": "Go",
	".rs": "Rust",
	".java": "Java",
	".kt": "Kotlin",
	".rb": "Ruby",
	".php": "PHP",
	".c": "C",
	".h": "C",
	".cpp": "C++",
	".cs": "C#",
	".swift": "Swift",
	".lua": "Lua",
	".css": "CSS",
	".scss": "SCSS",
	".svelte": "Svelte",
	".vue": "Vue",
	".tf": "Terraform",
	".nix": "Nix",
	".docx": "Word",
	".doc": "Word",
	".xlsx": "Excel",
	".pptx": "PowerPoint",
};

const KIND_LABEL: Record<DocumentKind, string> = {
	markdown: "Markdown",
	text: "Text",
	html: "Web page",
	pdf: "PDF",
	image: "Image",
	file: "File",
	issue: "Issue",
	request: "Pull request",
	message: "Message",
};

// What kind of file a document is, in a word: "PDF", "YAML", "Word".
export const kindLabel = (
	document: Pick<KbDocument, "kind" | "fileName">,
): string =>
	(document.kind === "text" || document.kind === "file"
		? BY_EXTENSION[extensionOf(document.fileName)]
		: undefined) ?? KIND_LABEL[document.kind];

// The Kind column on a wide table: its kind, with a PDF's pages.
export const kindColumn = (
	document: Pick<KbDocument, "kind" | "fileName" | "pages">,
): string =>
	document.kind === "pdf" && document.pages !== null
		? `PDF · ${document.pages} p.`
		: kindLabel(document);

// The language a code viewer highlights a text document in, by its file's
// extension; undefined for plain text.
const LANGUAGES: Readonly<Record<string, string>> = {
	".yaml": "yaml",
	".yml": "yaml",
	".json": "json",
	".toml": "toml",
	".ini": "ini",
	".xml": "xml",
	".sql": "sql",
	".sh": "bash",
	".bash": "bash",
	".ts": "typescript",
	".tsx": "tsx",
	".js": "javascript",
	".jsx": "jsx",
	".mjs": "javascript",
	".py": "python",
	".go": "go",
	".rs": "rust",
	".java": "java",
	".kt": "kotlin",
	".rb": "ruby",
	".php": "php",
	".c": "c",
	".h": "c",
	".cpp": "cpp",
	".cs": "csharp",
	".swift": "swift",
	".lua": "lua",
	".css": "css",
	".scss": "scss",
	".svelte": "svelte",
	".vue": "vue",
	".tf": "hcl",
	".nix": "nix",
};

export const codeLanguage = (fileName: string | null): string | undefined =>
	LANGUAGES[extensionOf(fileName)];

// The rows a page of the table shows, as its foot says it: "1–50 of 104".
export const rangeText = (page: number, shownRows: number, total: number) =>
	total === 0
		? "0 of 0"
		: `${(page * PAGE_SIZE + 1).toLocaleString("en")}–${(page * PAGE_SIZE + shownRows).toLocaleString("en")} of ${total.toLocaleString("en")}`;

export const pageCount = (total: number): number =>
	Math.max(1, Math.ceil(total / PAGE_SIZE));

const SCAN_NAMES: Readonly<Record<string, [string, string]>> = {
	".pdf": ["PDF", "PDF"],
	".md": ["Markdown", "Markdown"],
	".markdown": ["Markdown", "Markdown"],
	".png": ["image", "images"],
	".jpg": ["image", "images"],
	".jpeg": ["image", "images"],
	".webp": ["image", "images"],
	".html": ["web page", "web pages"],
	".htm": ["web page", "web pages"],
	".txt": ["text file", "text files"],
	".text": ["text file", "text files"],
};

// What a folder holds, as the Add folder sheet says it: "29 PDF, 12
// Markdown, 2 images, 2 YAML", most first.
export const scanText = (scan: FolderScan): string => {
	const counts = new Map<string, { n: number; one: string; many: string }>();
	for (const [extension, n] of Object.entries(scan.extensions)) {
		const [one, many] = SCAN_NAMES[extension] ?? [
			BY_EXTENSION[extension] ?? extension.slice(1).toUpperCase(),
			BY_EXTENSION[extension] ?? extension.slice(1).toUpperCase(),
		];
		const known = counts.get(one);
		counts.set(one, { n: (known?.n ?? 0) + n, one, many });
	}
	return [...counts.values()]
		.sort((a, b) => b.n - a.n || a.one.localeCompare(b.one))
		.map(({ n, one, many }) => `${n} ${n === 1 ? one : many}`)
		.join(", ");
};

// About how long processing has left, as the strip says it: "~1 min".
export const leftShort = (ms: number | null): string => {
	if (ms === null) return "";
	const minutes = Math.max(1, Math.round(ms / 60_000));
	return minutes < 60 ? `~${minutes} min` : `~${Math.round(minutes / 60)} h`;
};

// The steps a document goes through, as its Details list them.
const STEPS = [
	{ stage: "extract", label: "Text" },
	{ stage: "ocr", label: "OCR" },
	{ stage: "enrich", label: "Summary and tags" },
	{ stage: "chunk", label: "Passages" },
	{ stage: "embed", label: "Search index" },
] as const;

export type ProcessingStep = {
	label: string;
	// What the step found and the model it ran, "48 passages", "Qwen3.5 2B".
	text: string;
	at: number | null;
	state: "done" | "failed" | "waiting";
};

// Each step with what its last run found, from a document's history.
export const processingSteps = (
	history: readonly {
		stage: string;
		at: number;
		note: string;
		model: string | null;
	}[],
): ProcessingStep[] =>
	STEPS.map(({ stage, label }) => {
		const last = history.findLast((entry) => entry.stage === stage);
		if (last === undefined)
			return { label, text: "", at: null, state: "waiting" };
		const failed = last.note.startsWith("failed");
		const text = [last.note, last.model ?? ""]
			.filter(
				(part, index, parts) => part !== "" && parts.indexOf(part) === index,
			)
			.join(" · ");
		return { label, text, at: last.at, state: failed ? "failed" : "done" };
	});

// A day as Details says it, "Nov 2, 2026".
export const dayLong = (at: number): string =>
	new Date(at).toLocaleDateString("en", {
		month: "short",
		day: "numeric",
		year: "numeric",
	});

// A moment as Details says it, "Dec 14, 09:12".
export const momentText = (at: number): string =>
	`${new Date(at).toLocaleDateString("en", { month: "short", day: "numeric" })}, ${clockText(at)}`;

// The time of day, "09:12".
export const clockText = (at: number): string =>
	new Date(at).toLocaleTimeString("en-GB", {
		hour: "2-digit",
		minute: "2-digit",
	});

// What a document opened from search results marks: the query as typed,
// then its longer words, longest first, for when the words are apart.
export const seekTerms = (query: string): string[] => {
	const whole = query
		.replace(/["*()]/g, " ")
		.replace(/\s+/g, " ")
		.trim();
	const words = [...new Set(whole.split(" "))]
		.filter((word) => word.length >= 4)
		.sort((a, b) => b.length - a.length);
	return [...new Set([whole, ...words])].filter((term) => term !== "");
};
