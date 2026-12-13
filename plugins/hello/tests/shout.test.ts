import { describe, expect, it } from "vitest";
import { shout } from "../shout.ts";

describe("shout", () => {
	it("says the text in capitals as many times as asked, 1 to 5", () => {
		expect(shout(" hello ", 2)).toEqual({ text: "HELLO HELLO" });
		expect(shout("hi", 0)).toEqual({ text: "HI" });
		expect(shout("hi", 9).text.split(" ")).toHaveLength(5);
	});
});
