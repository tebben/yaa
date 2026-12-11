import { describe, expect, it } from "vitest";
import { ATTACHMENT_MARK, promptParts } from "../prompt-parts.ts";

const at = ATTACHMENT_MARK;

describe("promptParts", () => {
	it("puts each attachment where its mark is", () => {
		expect(promptParts(`fix ${at} with ${at}`, ["a", "b"])).toEqual([
			{ type: "text", text: "fix " },
			{ type: "attachment", attachment: "a" },
			{ type: "text", text: " with " },
			{ type: "attachment", attachment: "b" },
		]);
	});

	it("puts attachments without a mark after the text", () => {
		expect(promptParts("look", ["a"])).toEqual([
			{ type: "text", text: "look" },
			{ type: "attachment", attachment: "a" },
		]);
	});

	it("leaves out a mark without an attachment", () => {
		expect(promptParts(`a${at}b${at}c`, ["x"])).toEqual([
			{ type: "text", text: "a" },
			{ type: "attachment", attachment: "x" },
			{ type: "text", text: "bc" },
		]);
	});
});
