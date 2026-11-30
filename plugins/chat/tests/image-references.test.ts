import { lexer } from "marked";
import { describe, expect, it } from "vitest";
import { linkedImage, markedTokens, namedImages } from "../images.ts";

const named = (text: string) =>
	namedImages(markedTokens(lexer(text)), "/work").filter(
		(paths) => paths.length > 0,
	);

describe("images in a message", () => {
	it("takes a link only to an image of the worktree", () => {
		expect(linkedImage("/work/out/chart.PNG", "/work")).toBe("out/chart.PNG");
		expect(linkedImage("logo.svg", "/work")).toBe("logo.svg");
		expect(linkedImage("notes.md", "/work")).toBeUndefined();
		expect(linkedImage("/tmp/chart.png", "/work")).toBeUndefined();
		expect(linkedImage("https://x.test/a.png", "/work")).toBeUndefined();
	});

	it("lists the images each block names by a link or a path", () => {
		expect(
			named(
				"Saved `out/a.png` and [the logo](logo.svg).\n\n- in `src/main.ts`\n- see `out/b.webp`\n\n| File |\n| --- |\n| `out/c.gif` |",
			),
		).toEqual([["out/a.png", "logo.svg"], ["out/b.webp"], ["out/c.gif"]]);
	});

	it("shows each image once, and not again where it is embedded", () => {
		expect(
			named("`out/a.png` and `out/b.png`\n\n`out/a.png`\n\n![b](out/b.png)"),
		).toEqual([["out/a.png"]]);
	});

	it("leaves code blocks alone", () => {
		expect(named("```\nout/a.png\n```")).toEqual([]);
	});
});
