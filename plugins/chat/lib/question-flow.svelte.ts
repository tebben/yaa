import type {
	QuestionAnswer,
	QuestionField,
} from "@yaa/contracts/agent-events";
import { isTextEntry } from "@yaa/ui/focus";
import {
	answerValues,
	type FieldValues,
	hasAnswer,
	toggleChoice,
} from "./question.ts";

// What a question card is given, read again whenever it changes.
export type QuestionFlowInput = {
	fields: readonly QuestionField[];
	answered: QuestionAnswer["action"] | undefined;
	values: FieldValues;
	step: number;
	onset(name: string, value: FieldValues[string]): void;
	onstep(step: number): void;
	onanswer(answer: QuestionAnswer): void;
};

const YES_NO = [
	{ value: "yes", label: "Yes" },
	{ value: "no", label: "No" },
] as const;

// The steps of a question: the field in front, its options and what is
// chosen, picking, going on, and the keys that do both. Call while the
// component sets up.
export const createQuestionFlow = (input: () => QuestionFlowInput) => {
	const field = $derived(input().fields[input().step]);
	const last = $derived(input().step >= input().fields.length - 1);
	const options = $derived(
		field?.kind === "choice"
			? field.choices
			: field?.kind === "boolean"
				? YES_NO
				: [],
	);
	const chosen = $derived.by(() => {
		const value = field && input().values[field.name];
		if (field?.kind === "boolean") {
			return value === undefined ? [] : [value === true ? "yes" : "no"];
		}
		return Array.isArray(value)
			? value
			: typeof value === "string"
				? [value]
				: [];
	});

	// The name of the words of a choice of one, which are an answer of their
	// own: a pick clears them, and they clear the pick. In a choice of
	// several they go with the picks.
	const ownWords = $derived(
		field?.kind === "choice" && !field.multiple ? field.other?.name : undefined,
	);

	// The values with an option picked, or taken off in a choice of several.
	const picked = (value: string): FieldValues => {
		const { values } = input();
		if (field?.kind === "boolean") {
			return { ...values, [field.name]: value === "yes" };
		}
		if (field?.kind !== "choice") return values;
		return {
			...values,
			[field.name]: toggleChoice(field.multiple, values[field.name], value),
			...(ownWords === undefined ? {} : { [ownWords]: "" }),
		};
	};
	const pick = (value: string) => {
		if (field === undefined) return;
		input().onset(field.name, picked(value)[field.name] ?? "");
		if (ownWords !== undefined) input().onset(ownWords, "");
	};
	// Words typed in a choice's other row.
	const write = (words: string) => {
		if (field?.kind !== "choice" || field.other === undefined) return;
		input().onset(field.other.name, words);
		if (ownWords !== undefined) input().onset(field.name, "");
	};
	// Goes on from the values given, which a pick has not reached the input
	// with yet: to the next step, or with the answer on the last.
	const next = (now: FieldValues = input().values) => {
		if (field === undefined || !hasAnswer(field, now)) return;
		if (last) {
			input().onanswer({
				action: "accept",
				values: answerValues(input().fields, now),
			});
		} else input().onstep(input().step + 1);
	};

	// Number keys pick and move focus to the option, Space picks the one in
	// focus, and Enter picks it too where only one can be chosen, then goes
	// on. Moving between options is the list keys.
	const keys = (event: KeyboardEvent) => {
		if (
			input().answered !== undefined ||
			event.altKey ||
			event.ctrlKey ||
			event.metaKey
		) {
			return;
		}
		const target =
			event.target instanceof HTMLElement ? event.target : undefined;
		const card =
			event.currentTarget instanceof HTMLElement
				? event.currentTarget
				: undefined;
		if (event.key === "Enter" && !(target instanceof HTMLTextAreaElement)) {
			event.preventDefault();
			const single = field?.kind !== "choice" || !field.multiple;
			const value = target?.dataset["value"];
			if (single && value !== undefined) {
				pick(value);
				next(picked(value));
			} else next();
		} else if (!isTextEntry(target ?? null) && /^[1-9]$/.test(event.key)) {
			event.preventDefault();
			const index = Number(event.key) - 1;
			const option = options[index];
			if (option !== undefined) pick(option.value);
			card?.querySelectorAll<HTMLElement>("[data-option]")[index]?.focus();
		}
	};

	return {
		get field() {
			return field;
		},
		get last() {
			return last;
		},
		get options() {
			return options;
		},
		get chosen() {
			return chosen;
		},
		pick,
		write,
		next,
		// The card's keys, listened to from outside its markup.
		listen(node: HTMLElement) {
			node.addEventListener("keydown", keys);
			return () => node.removeEventListener("keydown", keys);
		},
		// A step takes the keyboard when it comes in, unless a message is being
		// written, so a number is not taken for one. The virtual list shows an
		// item only once it has measured it, so focus is tried again for a few
		// frames.
		take(node: HTMLElement) {
			const active = document.activeElement;
			const typing =
				(active instanceof HTMLTextAreaElement ||
					active instanceof HTMLInputElement) &&
				isTextEntry(active) &&
				active.value !== "";
			if (typing) return;
			let frame = 0;
			let tries = 10;
			const attempt = () => {
				const first = node.querySelector<HTMLElement>("[data-option], input");
				first?.focus();
				if (first !== null && document.activeElement !== first && tries-- > 0) {
					frame = requestAnimationFrame(attempt);
				}
			};
			attempt();
			return () => cancelAnimationFrame(frame);
		},
	};
};
