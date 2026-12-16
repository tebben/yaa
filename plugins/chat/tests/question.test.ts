import type { QuestionField } from "@yaa/contracts/agent-events";
import { describe, expect, it } from "vitest";
import {
	answerValues,
	answerWords,
	doneSteps,
	furthestStep,
	hasAnswer,
	isFilled,
	stepText,
	toggleChoice,
} from "../question.ts";

const library: QuestionField = {
	kind: "choice",
	name: "q0",
	title: "Library",
	description: "Which library?",
	required: true,
	multiple: false,
	choices: [
		{ value: "dayjs", label: "dayjs" },
		{ value: "luxon", label: "luxon" },
	],
	other: { name: "q0_custom" },
};
const note: QuestionField = {
	kind: "text",
	name: "note",
	title: "Note",
	required: false,
};

describe("stepText", () => {
	it("asks with the field's description, else the message of a lone field, else its title", () => {
		expect(stepText("Please answer", [library, note], 0)).toBe(
			"Which library?",
		);
		expect(stepText("Please answer", [library, note], 1)).toBe("Note");
		expect(stepText("Which one?", [{ ...note }], 0)).toBe("Which one?");
	});
});

describe("hasAnswer", () => {
	it("needs a value only from a required field, and words will do for a choice", () => {
		expect(hasAnswer(note, {})).toBe(true);
		expect(hasAnswer(library, {})).toBe(false);
		expect(hasAnswer(library, { q0: "dayjs" })).toBe(true);
		expect(hasAnswer(library, { q0_custom: "moment" })).toBe(true);
		expect(hasAnswer({ ...library, multiple: true }, { q0: [] })).toBe(false);
	});
});

describe("the stepper's marks", () => {
	it("checks a step passed or filled in, and goes as far as the first that needs an answer", () => {
		expect(isFilled(note, {})).toBe(false);
		expect(isFilled(note, { note: "x" })).toBe(true);
		expect(isFilled(library, { q0_custom: "moment" })).toBe(true);
		expect(furthestStep([note, library, note], {})).toBe(1);
		expect(furthestStep([note, library, note], { q0: "dayjs" })).toBe(2);
		expect(furthestStep([library, note], {})).toBe(0);
		expect(doneSteps([note, library, note], {}, 1)).toEqual([
			true,
			false,
			false,
		]);
		const later = { ...note, name: "later" };
		expect(doneSteps([note, library, later], { later: "x" }, 0)).toEqual([
			false,
			false,
			true,
		]);
	});
});

describe("answerValues", () => {
	it("sends the words of an other beside the choice, or alone", () => {
		expect(
			answerValues([library, note], { q0: "dayjs", q0_custom: "but small" }),
		).toEqual({ q0: "dayjs", q0_custom: "but small" });
		expect(answerValues([library, note], { q0_custom: "moment" })).toEqual({
			q0_custom: "moment",
		});
	});
});

describe("answerWords", () => {
	it("names what was chosen and written", () => {
		expect(answerWords(library, { q0: "luxon", q0_custom: "later" })).toEqual([
			"luxon",
			"later",
		]);
		expect(answerWords(library, { q0: "", q0_custom: "moment" })).toEqual([
			"moment",
		]);
		expect(
			answerWords(
				{ kind: "boolean", name: "b", title: "B", required: false },
				{ b: true },
			),
		).toEqual(["Yes"]);
	});
});

describe("toggleChoice", () => {
	it("picks one, or adds and removes among several", () => {
		expect(toggleChoice(false, "a", "b")).toBe("b");
		expect(toggleChoice(true, ["a"], "b")).toEqual(["a", "b"]);
		expect(toggleChoice(true, ["a", "b"], "a")).toEqual(["b"]);
	});
});
