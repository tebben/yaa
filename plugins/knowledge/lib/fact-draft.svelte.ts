import type { Fact } from "@yaa/contracts/kb";
import { factFields, factFromFields } from "../format.ts";
import type { Knowledge } from "./knowledge.svelte.ts";

// The fact editor's fields, and saving them: what is wrong stays shown, a
// saved fact closes the editor. A new one starts in `space`.
export const createFactDraft = (
	knowledge: Knowledge,
	fact: Fact | undefined,
	space: string,
	onclose: () => void,
) => {
	const fields = $state(factFields(fact, space));
	let problem = $state<string | undefined>(undefined);
	const save = async () => {
		const parsed = factFromFields(fields);
		if ("problem" in parsed) {
			problem = parsed.problem;
			return;
		}
		problem = undefined;
		await knowledge.saveFact(fact?.id, parsed.fact);
		if (knowledge.problem === undefined) onclose();
	};
	return {
		fields,
		get problem() {
			return problem;
		},
		save,
		// A key a field inside already handled, such as Escape closing a
		// choice's list, is left alone.
		keys(event: KeyboardEvent) {
			if (event.defaultPrevented) return;
			if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
				event.preventDefault();
				void save();
			} else if (event.key === "Escape") {
				event.preventDefault();
				onclose();
			}
		},
	};
};
