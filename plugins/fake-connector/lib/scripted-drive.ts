import { toBase64 } from "@yaa/contracts/base64";
import type { DriveFile, FilesProtocol } from "@yaa/contracts/files";
import type { Handlers } from "@yaa/contracts/server";

// A scripted cloud drive for the demo (docs/spec/04-connectors.md, Files):
// an Obsidian vault's daily notes synced to an inbox folder, the newest
// still being typed, so a knowledge source that moves notes after ingest
// shows one waiting.

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

const FOLDERS = [
	"/my-files",
	"/my-files/inbox",
	"/my-files/inbox/memory",
	"/my-files/Obsidian",
	"/my-files/Obsidian/Daily",
];

const note = (
	day: string,
	place: string,
	people: string[],
	tags: string[],
	text: string,
) =>
	[
		"---",
		`date: ${day}`,
		`place: ${place}`,
		`people: [${people.join(", ")}]`,
		`tags: [${tags.join(", ")}]`,
		"---",
		text,
		"",
	].join("\n");

const SEEDS: { name: string; ago: number; text: string }[] = [
	{
		name: "2026-12-12.md",
		ago: 3 * DAY,
		text: note(
			"2026-12-12",
			"Utrecht",
			["Anna"],
			["daily", "family"],
			"Market with [[Anna]] in the morning. Bought pears for the tart. #cooking",
		),
	},
	{
		name: "2026-12-13.md",
		ago: 2 * DAY,
		text: note(
			"2026-12-13",
			"Amsterdam",
			["Bas", "Noor"],
			["daily", "friends"],
			"Dinner at Noor's. Bas starts his new job in January.",
		),
	},
	{
		name: "2026-12-14.md",
		ago: 5 * MINUTE,
		text: note(
			"2026-12-14",
			"Utrecht",
			[],
			["daily"],
			"Long run along the canal, 14 km.",
		),
	},
];

export const createScriptedDrive = (
	now: () => number,
): Handlers<FilesProtocol> => {
	const start = now();
	const encoder = new TextEncoder();
	const folders = [...FOLDERS];
	const files: (DriveFile & { bytes: Uint8Array })[] = SEEDS.map(
		({ name, ago, text }, index) => ({
			id: `demo-drive-${index + 1}`,
			path: `/my-files/inbox/memory/${name}`,
			name,
			size: text.length,
			changedAt: start - ago,
			revision: `rev-${index + 1}`,
			bytes: encoder.encode(text),
		}),
	);
	const inside = (path: string, folder: string, deep: boolean) => {
		const rest = path.startsWith(`${folder}/`)
			? path.slice(folder.length + 1)
			: undefined;
		return rest !== undefined && (deep || !rest.includes("/"));
	};
	return {
		"files.folders": () => ({ folders: [...folders] }),
		"files.list": ({ folder, subfolders }) => ({
			files: files
				.filter((file) => inside(file.path, folder, subfolders))
				.map(({ bytes: _, ...file }) => file),
		}),
		"files.read"({ path }) {
			const file = files.find((f) => f.path === path);
			if (file === undefined) throw new Error(`No ${path}`);
			return { base64: toBase64(file.bytes) };
		},
		"files.settle"({ path, revision, action }) {
			const file = files.find((f) => f.path === path);
			if (file === undefined || file.revision !== revision) {
				return { done: false };
			}
			if (action.action === "trash") {
				files.splice(files.indexOf(file), 1);
			} else {
				if (!folders.includes(action.to)) folders.push(action.to);
				file.path = `${action.to}/${file.name}`;
			}
			return { done: true };
		},
	};
};
