import { describe, expect, it } from "vitest";
import {
	mentionQuery,
	suggestCommands,
	suggestFiles,
	withoutMention,
} from "../composing.ts";

const commands = [{ name: "edit" }, { name: "markdown" }, { name: "fail" }];

describe("suggestCommands", () => {
	it("suggests for a draft that is a slash and a word", () => {
		expect(suggestCommands("/", commands)).toEqual(commands);
		expect(suggestCommands("/md", commands)).toEqual([{ name: "markdown" }]);
		expect(suggestCommands("/md now", commands)).toEqual([]);
		expect(suggestCommands("see /md", commands)).toEqual([]);
	});

	it("stops once the draft names the only match", () => {
		expect(suggestCommands("/markdown", commands)).toEqual([]);
	});
});

describe("file mentions", () => {
	it("is the word after an @ that starts a word at the end", () => {
		expect(mentionQuery("@")).toBe("");
		expect(mentionQuery("look at @comp")).toBe("comp");
		expect(mentionQuery("mail me@home")).toBeUndefined();
		expect(mentionQuery("@done and more")).toBeUndefined();
	});

	it("takes the mention out of the draft", () => {
		expect(withoutMention("look at @comp")).toBe("look at ");
		expect(withoutMention("@comp")).toBe("");
		expect(withoutMention("no mention")).toBe("no mention");
	});

	it("lists the files that match, best first, and at most fifty", () => {
		const files = ["src/composer.ts", "docs/a.md", "src/Composer.svelte"];
		expect(suggestFiles("comp", files)).toEqual([
			"src/composer.ts",
			"src/Composer.svelte",
		]);
		const many = Array.from({ length: 80 }, (_, at) => `f${at}.ts`);
		expect(suggestFiles("", many)).toHaveLength(50);
	});
});
