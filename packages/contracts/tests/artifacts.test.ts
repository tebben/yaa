import { describe, expect, it } from "vitest";
import type { AgentEvent } from "../agent-events.ts";
import {
	type Artifact,
	artifactKind,
	artifactUrl,
	latestArtifacts,
	nextArtifact,
	toolWrites,
	writtenOutside,
} from "../artifacts.ts";
import { imageMime } from "../worktree-files.ts";

const artifact = (id: string, version: number, source: string): Artifact => ({
	type: "artifact",
	id,
	version,
	title: `${id} v${version}`,
	folder: "0".repeat(24),
	file: "index.html",
	source,
});

const root = "/work/repo";

describe("artifacts", () => {
	it("shows a file by its extension", () => {
		expect(artifactKind("index.html")).toBe("page");
		expect(artifactKind("chart.PNG")).toBe("image");
		expect(artifactKind("demo.webm")).toBe("video");
		expect(artifactKind("report.pdf")).toBe("pdf");
		expect(artifactKind("spec.md")).toBe("markdown");
		expect(artifactKind("flow.mmd")).toBe("diagram");
		expect(artifactKind("data.csv")).toBe("text");
		expect(artifactKind("README")).toBe("text");
		expect(artifactKind("deck.pptx")).toBe("other");
	});

	it("puts each folder on a host of its own", () => {
		expect(artifactUrl("ab", "docs/a b.html")).toBe(
			"yaa-artifact://ab/docs/a%20b.html",
		);
	});

	it("lists each artifact once, as its latest version, first published first", () => {
		const events: AgentEvent[] = [
			artifact("a", 1, "/tmp/a.html"),
			artifact("b", 1, "/tmp/b.png"),
			artifact("a", 2, "/tmp/a.html"),
		];
		expect(
			latestArtifacts(events).map(({ id, version }) => [id, version]),
		).toEqual([
			["a", 2],
			["b", 1],
		]);
	});

	it("makes a publish a new version by id or by path, else a new artifact", () => {
		const events: AgentEvent[] = [
			artifact("a", 1, "/tmp/a.html"),
			artifact("a", 2, "/tmp/a.html"),
		];
		const newId = () => "n";
		expect(nextArtifact(events, "/tmp/a.html", undefined, newId)).toEqual({
			id: "a",
			version: 3,
		});
		expect(nextArtifact(events, "/tmp/other.html", "a", newId)).toEqual({
			id: "a",
			version: 3,
		});
		expect(nextArtifact(events, "/tmp/b.html", undefined, newId)).toEqual({
			id: "n",
			version: 1,
		});
		expect(nextArtifact(events, "/tmp/b.html", "x", newId)).toBeUndefined();
	});

	it("follows a tool call through its updates", () => {
		const events: AgentEvent[] = [
			{
				type: "tool.start",
				toolCallId: "t",
				title: "Write",
				kind: "edit",
				status: "pending",
			},
			{
				type: "tool.update",
				toolCallId: "t",
				locations: [{ path: "/tmp/a.html" }],
			},
			{ type: "tool.end", toolCallId: "t", status: "completed" },
		];
		expect(toolWrites(events)).toEqual([
			{
				kind: "edit",
				completed: true,
				locations: [{ path: "/tmp/a.html" }],
				output: undefined,
			},
		]);
	});

	it("finds the files completed calls wrote outside the worktree", () => {
		const diff = (path: string) => [
			{ type: "diff" as const, path, newText: "" },
		];
		const written = writtenOutside(
			[
				{ completed: true, output: diff("/tmp/report.html") },
				{ completed: false, output: diff("/tmp/waiting.html") },
				{ completed: true, output: diff(`${root}/src/a.ts`) },
				{ completed: true, output: diff("/tmp/shown.png") },
				{ completed: true, kind: "read", locations: [{ path: "/etc/hosts" }] },
				{ completed: true, kind: "edit", locations: [{ path: "/tmp/b.md" }] },
				{ completed: true, output: diff("/work/repo-2/c.txt") },
			],
			new Set(["/tmp/shown.png"]),
			root,
		);
		expect(written).toEqual([
			"/tmp/report.html",
			"/tmp/b.md",
			"/work/repo-2/c.txt",
		]);
	});

	it("reads Windows paths, from a worktree on Windows", () => {
		const diff = (path: string) => [
			{ type: "diff" as const, path, newText: "" },
		];
		const written = writtenOutside(
			[
				"C:\\Temp\\report.html",
				"D:/out/b.md",
				"C:\\work\\repo\\a.ts",
				"a.ts",
			].map((path) => ({ completed: true, output: diff(path) })),
			new Set(),
			"C:\\work\\repo",
		);
		expect(written).toEqual(["C:\\Temp\\report.html", "D:/out/b.md"]);
	});
});

describe("images", () => {
	it("reads the types Chromium shows, whatever the case", () => {
		for (const [file, mime] of [
			["favicon.ico", "image/x-icon"],
			["pointer.CUR", "image/x-icon"],
			["a/b.bmp", "image/bmp"],
			["anim.apng", "image/apng"],
			["photo.JFIF", "image/jpeg"],
			["photo.pjpeg", "image/jpeg"],
			["photo.pjp", "image/jpeg"],
		] as const) {
			expect(imageMime(file), file).toBe(mime);
			expect(artifactKind(file), file).toBe("image");
		}
	});

	it("leaves out the formats an image element does not decode", () => {
		for (const file of ["a.tiff", "a.heic", "a.psd", "a.dng", "a.jxl"]) {
			expect(imageMime(file), file).toBeUndefined();
		}
	});

	it("takes a name with no extension for no image", () => {
		for (const file of [
			"png",
			"svg",
			"dir.svg/readme",
			"foo.bar/png",
			".png",
			"",
		]) {
			expect(imageMime(file), file).toBeUndefined();
		}
	});
});
