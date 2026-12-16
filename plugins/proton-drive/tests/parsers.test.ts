import { describe, expect, it } from "vitest";
import {
	childPath,
	classifyProtonError,
	parseProtonAccount,
	parseProtonList,
	parseProtonOutcomes,
	parseProtonRevision,
	parseProtonVersion,
} from "../parsers.ts";

const node = (
	name: string,
	type: string,
	revision?: { uid: string; creationTime: string; claimedSize?: number },
) => ({
	uid: `volume~${name}`,
	parentUid: "volume~parent",
	name: { ok: true, value: name },
	type,
	creationTime: "2026-12-01T08:00:00.000Z",
	modificationTime: "2026-12-14T09:00:00.000Z",
	...(revision === undefined ? {} : { activeRevision: revision }),
	isShared: false,
});

describe("Proton Drive CLI output", () => {
	it("reads a folder's files by their revision's time, its folders by path, and skips names that did not decrypt", () => {
		const stdout = `[\n${[
			node("2026-12-14.md", "file", {
				uid: "rev1",
				creationTime: "2026-12-14T21:30:00.000Z",
				claimedSize: 120,
			}),
			node("done", "folder"),
			{ ...node("x", "file"), name: { ok: false, error: {} } },
		]
			.map((entry) => JSON.stringify(entry))
			.join(",\n")}\n]\n`;
		expect(parseProtonList(stdout, "/my-files/inbox/memory/")).toEqual({
			files: [
				{
					id: "volume~2026-12-14.md",
					path: "/my-files/inbox/memory/2026-12-14.md",
					name: "2026-12-14.md",
					size: 120,
					changedAt: Date.parse("2026-12-14T21:30:00.000Z"),
					revision: "rev1",
				},
			],
			folders: ["/my-files/inbox/memory/done"],
		});
		expect(parseProtonList("[\n]\n", "/my-files").files).toEqual([]);
	});

	it("reads a node's revision, and what a move or trash refused", () => {
		expect(
			parseProtonRevision(
				JSON.stringify(
					node("a.md", "file", {
						uid: "rev2",
						creationTime: "2026-12-14T21:30:00Z",
					}),
				),
			),
		).toBe("rev2");
		expect(parseProtonRevision(JSON.stringify(node("done", "folder")))).toBe(
			null,
		);
		expect(
			parseProtonOutcomes(
				'[\n{"uid":"a","ok":true},\n{"uid":"b","ok":false,"error":{"message":"A file with that name exists"}},\n{"uid":"c","ok":false,"error":{}}\n]',
			),
		).toEqual(["A file with that name exists", "Proton Drive refused"]);
	});

	it("reads the version and tells a signed-out session from a missing path", () => {
		expect(
			parseProtonVersion(
				"Proton Drive CLI linux-drive-cli@0.9.0\nProton Drive SDK 0.14.1\n",
			),
		).toBe("0.9.0");
		expect(classifyProtonError("You need to login first", "").kind).toBe(
			"auth",
		);
		expect(classifyProtonError("Node not found: /my-files/x", "").kind).toBe(
			"not-found",
		);
		expect(childPath("/my-files/", "a.md")).toBe("/my-files/a.md");
		expect(
			parseProtonAccount(
				JSON.stringify({
					...node("my-files", "folder"),
					ownedBy: { email: "you@proton.me" },
				}),
			),
		).toBe("you@proton.me");
	});
});
