// What the editor keeps in plugin storage for a worktree, and reading it
// back.
import { textQuery } from "@yaa/contracts/text-search";
import { editorTarget } from "@yaa/contracts/worktree-files";
import * as z from "zod";
import { targetKey } from "./tabs.ts";

// A worktree's tabs, left to right. The one preview tab is reused by the next
// file opened. `closed` holds the paths to reopen, the latest last.
export const tabsState = z.object({
	open: z.array(z.object({ target: editorTarget, preview: z.boolean() })),
	active: z.string().nullable(),
	closed: z.array(editorTarget),
});

// A file's unsaved text, and the version on disk it was made from.
export const draft = z.object({
	path: z.string(),
	text: z.string(),
	version: z.string().nullable(),
});

const { text: _text, ...toggles } = textQuery.shape;
export const searchToggles = z.object(toggles);

// A worktree's search as it was left: what was typed, the toggles and the
// selected match.
export const searchMemory = z.object({
	text: z.string(),
	toggles: searchToggles,
	selected: z.object({ path: z.string(), line: z.number() }).nullable(),
});

// Which files Go to file lists beside the ones git does not ignore.
export const fileToggles = searchToggles.pick({ hidden: true, ignored: true });

// Tabs as stored before they could show diffs.
const oldTabs = z
	.object({
		open: z.array(z.object({ path: z.string(), preview: z.boolean() })),
		active: z.string().nullable(),
		closed: z.array(z.string()),
	})
	.transform(({ open, active, closed }) => ({
		open: open.map(({ path, preview }) => ({
			target: { kind: "file" as const, path },
			preview,
		})),
		active: active === null ? null : targetKey({ kind: "file", path: active }),
		closed: closed.map((path) => ({ kind: "file" as const, path })),
	}));

export const storedTabs = z.union([tabsState, oldTabs]);

export type TabsState = z.infer<typeof tabsState>;
export type Draft = z.infer<typeof draft>;
export type SearchToggles = z.infer<typeof searchToggles>;
export type FileToggles = z.infer<typeof fileToggles>;

// The value kept under the key, or `empty` when there is none or it cannot be
// read.
export const readStored = async <T>(
	storage: { get(key: string): Promise<unknown> },
	key: string,
	schema: z.ZodType<T>,
	empty: T,
): Promise<T> => {
	const value = await storage.get(key);
	if (value === undefined) return empty;
	const parsed = schema.safeParse(value);
	if (parsed.success) return parsed.data;
	console.warn(`Stored ${key} could not be read`, parsed.error);
	return empty;
};
