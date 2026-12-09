import * as z from "zod";

// A worktree's files as core reads them for plugins. Paths are relative to
// the worktree's folder, with `/` between names.

const IMAGE_TYPES: Record<string, string> = {
	png: "image/png",
	jpg: "image/jpeg",
	jpeg: "image/jpeg",
	gif: "image/gif",
	webp: "image/webp",
	avif: "image/avif",
	svg: "image/svg+xml",
	ico: "image/x-icon",
	cur: "image/x-icon",
	bmp: "image/bmp",
	apng: "image/apng",
	jfif: "image/jpeg",
	pjpeg: "image/jpeg",
	pjp: "image/jpeg",
};

// The types of the images the app shows.
export const IMAGE_MIME_TYPES: ReadonlySet<string> = new Set(
	Object.values(IMAGE_TYPES),
);

// The type of the image a path names, by its extension; undefined for a file
// the app does not show as one. A name with no extension, such as `png` or
// `.png`, is no image, whatever a folder above it is called.
export const imageMime = (path: string): string | undefined => {
	const name = path.slice(path.lastIndexOf("/") + 1);
	const dot = name.lastIndexOf(".");
	return dot <= 0 ? undefined : IMAGE_TYPES[name.slice(dot + 1).toLowerCase()];
};

// What `git ls-files` knows of: tracked and untracked files, ignored ones
// left out, and the folders git does not look into, such as a submodule, a
// repository inside the worktree or a folder that holds no file.
export const gitFiles = z.object({
	files: z.array(z.string()),
	folders: z.array(z.string()),
});

export const ignoredFiles = z.object({
	paths: z.array(z.string()),
	truncated: z.boolean(),
});

// The latest commit that changed a file, and what it changed it from; null
// when no commit has.
export const lastChange = z
	.object({ commit: z.string(), parent: z.string().nullable() })
	.nullable();

export const gitChangeKind = z.enum([
	"modified",
	"added",
	"deleted",
	"renamed",
	"copied",
	"typeChanged",
	"untracked",
	"unmerged",
]);

export const gitSection = z.enum(["staged", "unstaged"]);
export const gitAction = z.enum(["stage", "unstage", "discard"]);
export const gitSource = z.enum(["head", "index"]);
export const commitHash = z.string().regex(/^[0-9a-f]{4,64}$/);
// Where a file's text is read from: HEAD, the index, one of the three sides
// of a conflict in it, or a commit.
export const gitRevision = z.union([
	gitSource,
	z.enum(["base", "current", "incoming"]),
	z.object({ commit: commitHash }),
]);
export const editorTarget = z.discriminatedUnion("kind", [
	z.object({ kind: z.literal("file"), path: z.string() }),
	z.object({ kind: z.literal("diff"), path: z.string(), section: gitSection }),
	// A conflicted file, to resolve.
	z.object({ kind: z.literal("merge"), path: z.string() }),
	// What the branch changed in a file since its base, the merge-base with
	// its target: the base's text against the worktree's file, which can be
	// edited.
	z.object({
		kind: z.literal("branch"),
		path: z.string(),
		originalPath: z.string().optional(),
		base: commitHash,
	}),
	// What a commit did to a file, against its parent; read-only.
	z.object({
		kind: z.literal("commit"),
		path: z.string(),
		originalPath: z.string().optional(),
		commit: commitHash,
		parent: commitHash.nullable(),
	}),
	// The worktree's review report as read-only Markdown, kept up to date as
	// the review changes.
	z.object({ kind: z.literal("report") }),
	// An artifact a chat's agent published, read-only, as the version stored
	// in `folder` (docs/spec/05-agents-chat.md); a later version takes its
	// tab.
	z.object({
		kind: z.literal("artifact"),
		chat: z.string(),
		id: z.string(),
		version: z.number().int(),
		title: z.string(),
		folder: z.string(),
		file: z.string(),
	}),
]);

// How the two sides of a conflict clash; `current` and `incoming` are the
// sides, as in `RepoState`.
export const gitConflict = z.enum([
	"bothModified",
	"bothAdded",
	"bothDeleted",
	"addedByCurrent",
	"addedByIncoming",
	"deletedByCurrent",
	"deletedByIncoming",
]);

// A file with uncommitted changes: what is staged, and what is not. An
// untracked file has only the latter; a conflicted one is unmerged there.
export const gitChange = z.object({
	path: z.string(),
	// The original path of a rename or copy, when git reports one.
	originalPath: z.string().optional(),
	staged: gitChangeKind.nullable(),
	unstaged: gitChangeKind.nullable(),
	// For an unmerged file.
	conflict: gitConflict.optional(),
});

// Where a branch left its target: the target's name, the ref read for it
// (its remote copy when there is one) and the merge-base commit.
export const branchBase = z.object({
	target: z.string(),
	ref: z.string(),
	commit: commitHash,
});

// A file the branch changed since its base, uncommitted changes included,
// with the lines added and removed; null for a binary file.
export const branchChange = z.object({
	path: z.string(),
	originalPath: z.string().optional(),
	kind: z.enum([
		"added",
		"modified",
		"deleted",
		"renamed",
		"copied",
		"typeChanged",
		// New and not yet tracked: its lines are not counted.
		"untracked",
	]),
	added: z.number().int().nonnegative().nullable(),
	removed: z.number().int().nonnegative().nullable(),
});

// The branch's changes since its base; no base on the target itself, or
// when the target cannot be found.
export const branchChanges = z.object({
	base: branchBase.nullable(),
	files: z.array(branchChange),
});

export const dirEntry = z.object({
	name: z.string(),
	folder: z.boolean(),
});

// A file's text as it is on disk. `version` stands for its bytes: a write
// names the one it replaces. A `binary` file is not UTF-8 text.
export const fileContent = z.discriminatedUnion("kind", [
	z.object({
		kind: z.literal("text"),
		text: z.string(),
		version: z.string(),
	}),
	z.object({ kind: z.literal("binary") }),
	z.object({ kind: z.literal("tooLarge") }),
	z.object({ kind: z.literal("missing") }),
]);

// A bounded file's bytes, encoded for the plugin transport.
export const fileBytes = z.discriminatedUnion("kind", [
	z.object({ kind: z.literal("bytes"), data: z.base64() }),
	z.object({ kind: z.literal("tooLarge") }),
	z.object({ kind: z.literal("missing") }),
]);

export const remoteImage = z.object({
	data: z.base64(),
	mime: z.string(),
});

// `changed`: nothing was written, because the file was not at the version the
// write named. `version` is what it is at now, null when it is not there.
export const fileWrite = z.discriminatedUnion("kind", [
	z.object({ kind: z.literal("written"), version: z.string() }),
	z.object({ kind: z.literal("changed"), version: z.string().nullable() }),
]);

export type GitFiles = z.infer<typeof gitFiles>;
export type IgnoredFiles = z.infer<typeof ignoredFiles>;
export type LastChange = z.infer<typeof lastChange>;
export type GitChangeKind = z.infer<typeof gitChangeKind>;
export type GitChange = z.infer<typeof gitChange>;
export type GitSection = z.infer<typeof gitSection>;
export type GitAction = z.infer<typeof gitAction>;
export type GitSource = z.infer<typeof gitSource>;
export type GitRevision = z.infer<typeof gitRevision>;
export type GitConflict = z.infer<typeof gitConflict>;
export type EditorTarget = z.infer<typeof editorTarget>;
export type BranchBase = z.infer<typeof branchBase>;
export type BranchChange = z.infer<typeof branchChange>;
export type BranchChanges = z.infer<typeof branchChanges>;
export type DirEntry = z.infer<typeof dirEntry>;
export type FileContent = z.infer<typeof fileContent>;
export type FileBytes = z.infer<typeof fileBytes>;
export type RemoteImage = z.infer<typeof remoteImage>;
export type FileWrite = z.infer<typeof fileWrite>;
