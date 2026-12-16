import * as z from "zod";
import { defineProtocol } from "./lib/define.ts";

// The files category of connectors (docs/spec/04-connectors.md, Files):
// a cloud drive's folders, which a knowledge base source reads and, after
// ingest, moves or trashes (docs/spec/16-knowledge-base.md, Sources).

// A file in a drive. `id` is the drive's own and stays while the file moves
// or is renamed; `revision` changes with every new content.
export const driveFile = z.object({
	id: z.string().min(1),
	// Where it is, from the drive's root, such as `/my-files/inbox/a.md`.
	path: z.string().min(1),
	name: z.string().min(1),
	size: z.number().int().nullable(),
	// When its content last changed, in milliseconds since the epoch.
	changedAt: z.number(),
	revision: z.string().min(1),
});

// What happens to a file once the knowledge base stored it: it stays, moves
// to a folder or goes to the trash.
export const afterIngest = z.discriminatedUnion("action", [
	z.object({ action: z.literal("keep") }),
	z.object({ action: z.literal("move"), to: z.string().min(1) }),
	z.object({ action: z.literal("trash") }),
]);

export const filesProtocol = defineProtocol({
	requests: {
		// Every folder of the signed-in account, by path, for a picker.
		"files.folders": {
			params: z.object({}),
			result: z.object({ folders: z.array(z.string()) }),
		},
		// The files in a folder, and in its subfolders when asked.
		"files.list": {
			params: z.object({ folder: z.string().min(1), subfolders: z.boolean() }),
			result: z.object({ files: z.array(driveFile) }),
		},
		// A file's content, in base64.
		"files.read": {
			params: z.object({ path: z.string().min(1) }),
			result: z.object({ base64: z.string() }),
		},
		// Moves the file to a folder, which is made when missing, or to the
		// trash; only while its content is still `revision`. False when it
		// changed since, and the file stays where it is.
		"files.settle": {
			params: z.object({
				path: z.string().min(1),
				revision: z.string().min(1),
				action: z.discriminatedUnion("action", [
					z.object({ action: z.literal("move"), to: z.string().min(1) }),
					z.object({ action: z.literal("trash") }),
				]),
			}),
			result: z.object({ done: z.boolean() }),
		},
	},
	events: {},
});

// A knowledge base source's ref for a drive folder: `<connector>:<folder>`.
// A connector's id has no colon; a folder's path may.
export const folderRef = (connector: string, folder: string) =>
	`${connector}:${folder}`;

export const parseFolderRef = (ref: string) => {
	const at = ref.indexOf(":");
	if (at <= 0 || at === ref.length - 1) {
		throw new Error(`Not a drive folder: ${ref}`);
	}
	return { connector: ref.slice(0, at), folder: ref.slice(at + 1) };
};

export type DriveFile = z.infer<typeof driveFile>;
export type AfterIngest = z.infer<typeof afterIngest>;
export type FilesProtocol = typeof filesProtocol;
