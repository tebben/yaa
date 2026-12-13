import type { AgentEvent, ToolKind } from "./agent-events.ts";
import { artifactScheme } from "./app-urls.ts";
import { imageMime } from "./worktree-files.ts";

// An artifact as its latest version has it (docs/spec/05-agents-chat.md).
export type Artifact = Extract<AgentEvent, { type: "artifact" }>;

// How an artifact is shown: a web page, an image, a video or a PDF as the
// browser shows them, Markdown in its read view, a Mermaid diagram drawn,
// text as code, and anything else not at all.
export type ArtifactKind =
	| "page"
	| "image"
	| "video"
	| "pdf"
	| "markdown"
	| "diagram"
	| "text"
	| "other";

const KINDS: Record<string, ArtifactKind> = {
	html: "page",
	htm: "page",
	mp4: "video",
	webm: "video",
	pdf: "pdf",
	md: "markdown",
	markdown: "markdown",
	mmd: "diagram",
	mermaid: "diagram",
};

// Files no viewer reads as text: office documents, archives and programs.
const BINARY = new Set([
	"pptx",
	"ppt",
	"key",
	"odp",
	"docx",
	"doc",
	"odt",
	"xlsx",
	"xls",
	"ods",
	"zip",
	"gz",
	"tgz",
	"tar",
	"7z",
	"exe",
	"bin",
	"so",
	"wasm",
	"mov",
	"mp3",
	"wav",
	"tiff",
]);

const extension = (file: string) => {
	const name = file.slice(file.lastIndexOf("/") + 1);
	const dot = name.lastIndexOf(".");
	return dot <= 0 ? "" : name.slice(dot + 1).toLowerCase();
};

// What a file is shown as, by its extension. A file without one is text.
export const artifactKind = (file: string): ArtifactKind => {
	if (imageMime(file) !== undefined) return "image";
	const ext = extension(file);
	return KINDS[ext] ?? (BINARY.has(ext) ? "other" : "text");
};

// The language a text artifact's code is highlighted as: its extension.
export const artifactLanguage = (file: string): string => extension(file);

// Where the app reads a stored artifact's file: each folder is a host of its
// own, so one page cannot read another's.
export const artifactUrl = (folder: string, file: string): string =>
	`${artifactScheme}://${folder}/${file.split("/").map(encodeURIComponent).join("/")}`;

// The chat's artifacts in the order they were first published, each as its
// latest version.
export const latestArtifacts = (events: readonly AgentEvent[]): Artifact[] => {
	const found = new Map<string, Artifact>();
	for (const event of events) {
		if (event.type !== "artifact") continue;
		const known = found.get(event.id);
		if (known === undefined || event.version > known.version) {
			found.set(event.id, event);
		}
	}
	return [...found.values()];
};

// What a publish of `source` becomes: a new version of the artifact `id`
// names, or of the one last published from the same path, else a new
// artifact. Undefined for an id the chat has no artifact of.
export const nextArtifact = (
	events: readonly AgentEvent[],
	source: string,
	id: string | undefined,
	newId: () => string,
): { id: string; version: number } | undefined => {
	const artifacts = latestArtifacts(events);
	const earlier =
		id === undefined
			? artifacts.findLast((artifact) => artifact.source === source)
			: artifacts.find((artifact) => artifact.id === id);
	if (earlier !== undefined) {
		return { id: earlier.id, version: earlier.version + 1 };
	}
	return id === undefined ? { id: newId(), version: 1 } : undefined;
};

// An absolute path: `/a` on Unix, `C:\a` or `C:/a` on Windows.
const ABSOLUTE = /^(\/|[A-Za-z]:[\\/])/;

const outside = (path: string, root: string) =>
	ABSOLUTE.test(path) &&
	path !== root &&
	!path.startsWith(`${root}/`) &&
	!path.startsWith(`${root}\\`);

type ToolEvent = Extract<AgentEvent, { type: "tool.end" }>;

// What a finished tool call says it did to files.
export type ToolWrites = {
	kind?: ToolKind | undefined;
	completed: boolean;
	locations?: ToolEvent["locations"];
	output?: ToolEvent["output"];
};

// Each tool call of the events as it stands after them: an update replaces
// what it sends, as ACP's tool call updates do.
export const toolWrites = (events: readonly AgentEvent[]): ToolWrites[] => {
	const calls = new Map<string, ToolWrites>();
	for (const event of events) {
		if (
			event.type !== "tool.start" &&
			event.type !== "tool.update" &&
			event.type !== "tool.end"
		) {
			continue;
		}
		const call = calls.get(event.toolCallId) ?? { completed: false };
		calls.set(event.toolCallId, {
			kind: event.kind ?? call.kind,
			completed:
				event.status === undefined
					? call.completed
					: event.status === "completed",
			locations: event.locations ?? call.locations,
			output: event.output ?? call.output,
		});
	}
	return [...calls.values()];
};

// The files completed tool calls wrote outside the worktree's folder that
// are not published, oldest first. A call that waits, as for permission, may
// show the diff it would make, so only a completed one counts. A diff says a
// file was written; a location alone does not, unless the call is an edit.
export const writtenOutside = (
	calls: Iterable<ToolWrites>,
	published: ReadonlySet<string>,
	root: string,
): string[] => {
	const written = new Set<string>();
	const add = (path: string) => {
		if (outside(path, root) && !published.has(path)) written.add(path);
	};
	for (const { kind, completed, locations, output } of calls) {
		if (!completed) continue;
		if (kind === "edit") {
			for (const { path } of locations ?? []) add(path);
		}
		for (const part of output ?? []) {
			if (part.type === "diff") add(part.path);
		}
	}
	return [...written];
};
