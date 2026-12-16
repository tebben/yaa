import type { DriveFile } from "@yaa/contracts/files";
import { ConnectorError } from "@yaa/plugin-api";
import * as z from "zod";

// What the Proton Drive CLI prints with `--json`: a node as its SDK's
// `NodeEntity` serialises, dates as ISO text, a name that failed to decrypt
// as `ok: false`.
const node = z.object({
	uid: z.string(),
	name: z.union([
		z.object({ ok: z.literal(true), value: z.string() }),
		z.object({ ok: z.literal(false) }),
	]),
	type: z.string(),
	modificationTime: z.string(),
	activeRevision: z
		.object({
			uid: z.string(),
			creationTime: z.string(),
			claimedSize: z.number().optional(),
		})
		.optional(),
});
type Node = z.infer<typeof node>;

// A move or trash result, one per node.
const outcome = z.object({
	uid: z.string(),
	ok: z.boolean(),
	error: z.unknown().optional(),
});

const json = (stdout: string): unknown => {
	try {
		return JSON.parse(stdout);
	} catch {
		throw new ConnectorError(
			"error",
			`Proton Drive CLI printed: ${stdout.trim().slice(0, 200)}`,
		);
	}
};

const nameOf = (found: Node) => (found.name.ok ? found.name.value : null);

// A folder's path joined with a name in it.
export const childPath = (folder: string, name: string) =>
	`${folder.replace(/\/+$/, "")}/${name}`;

// A folder's children as `filesystem list --json` prints them: the files,
// with their place, and the folders, by path. A node whose name did not
// decrypt is left out.
export const parseProtonList = (stdout: string, folder: string) => {
	const nodes = z.array(node).parse(json(stdout));
	const files: DriveFile[] = [];
	const folders: string[] = [];
	for (const found of nodes) {
		const name = nameOf(found);
		if (name === null) continue;
		const path = childPath(folder, name);
		if (found.type === "folder") folders.push(path);
		const revision = found.activeRevision;
		if (found.type !== "file" || revision === undefined) continue;
		files.push({
			id: found.uid,
			path,
			name,
			size: revision.claimedSize ?? null,
			// A new revision is a new content; a rename or move is not.
			changedAt: Date.parse(revision.creationTime),
			revision: revision.uid,
		});
	}
	return { files, folders };
};

// A node's active revision, as `filesystem info --json` prints it; null for
// a folder.
export const parseProtonRevision = (stdout: string): string | null =>
	node.parse(json(stdout)).activeRevision?.uid ?? null;

// The account a node is in, as `filesystem info --json` names its owner.
export const parseProtonAccount = (stdout: string): string | undefined =>
	z
		.object({ ownedBy: z.object({ email: z.string().optional() }).optional() })
		.parse(json(stdout)).ownedBy?.email;

// The nodes a move or trash did not move, with why.
export const parseProtonOutcomes = (stdout: string): string[] =>
	z
		.array(outcome)
		.parse(json(stdout))
		.filter((result) => !result.ok)
		.map((result) => {
			const error = result.error;
			return typeof error === "object" &&
				error !== null &&
				"message" in error &&
				typeof error.message === "string"
				? error.message
				: "Proton Drive refused";
		});

// `proton-drive --version` prints `Proton Drive CLI <build>@<version>`.
export const parseProtonVersion = (stdout: string): string | undefined =>
	/Proton Drive CLI\s+\S*?(\d+\.\d+\.\d+\S*)/.exec(stdout)?.[1];

// What a failed command means: signed out, a path that is not there, or
// another problem.
export const classifyProtonError = (stderr: string, stdout: string) => {
	const detail = (stderr || stdout).trim() || "proton-drive failed";
	if (/login first|not logged in|session expired/i.test(detail)) {
		return new ConnectorError("auth", detail);
	}
	if (/not found|does not exist|no such/i.test(detail)) {
		return new ConnectorError("not-found", detail);
	}
	return new ConnectorError("error", detail);
};
