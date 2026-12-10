import { describe, expect, it } from "vitest";
import { createEscapeChord } from "../escape-chord.ts";

const jk = { chord: "jk", timeout: 200 } as const;
const field = {};

describe("createEscapeChord", () => {
	it("completes on the second key typed in time after the first", () => {
		const chord = createEscapeChord();
		expect(chord.typed(jk, "j", field, 0)).toBe(false);
		expect(chord.typed(jk, "k", field, 200)).toBe(true);
	});

	it("does not complete when the second key comes late", () => {
		const chord = createEscapeChord();
		chord.typed(jk, "j", field, 0);
		expect(chord.typed(jk, "k", field, 201)).toBe(false);
	});

	it("needs the keys in a row, in one field", () => {
		const chord = createEscapeChord();
		chord.typed(jk, "j", field, 0);
		chord.typed(jk, "x", field, 10);
		expect(chord.typed(jk, "k", field, 20)).toBe(false);
		chord.typed(jk, "j", field, 30);
		expect(chord.typed(jk, "k", {}, 40)).toBe(false);
		chord.typed(jk, "j", field, 50);
		chord.reset();
		expect(chord.typed(jk, "k", field, 60)).toBe(false);
	});

	it("starts again after it completes, so a third key of a pair types", () => {
		const jj = { chord: "jj", timeout: 200 } as const;
		const chord = createEscapeChord();
		expect(chord.typed(jj, "j", field, 0)).toBe(false);
		expect(chord.typed(jj, "j", field, 10)).toBe(true);
		expect(chord.typed(jj, "j", field, 20)).toBe(false);
		expect(chord.typed(jj, "j", field, 30)).toBe(true);
	});

	it("never completes without a chord", () => {
		const chord = createEscapeChord();
		const none = { chord: "none", timeout: 200 } as const;
		expect(chord.typed(none, "n", field, 0)).toBe(false);
		expect(chord.typed(none, "o", field, 10)).toBe(false);
	});
});
