import type { Fact } from "@yaa/contracts/kb";
import { factFields, factFromFields } from "../format.ts";
import type { Knowledge } from "./knowledge.svelte.ts";

// The fact editor's fields, and saving them: what is wrong stays shown, a
// saved fact closes the editor.
export const createFactDraft = (
	knowledge: Knowledge,
	fact: Fact | undefined,
) => {
	const fields = $state(factFields(fact, "work"));
	let problem = $state<string | undefined>(undefined);
	return {
		fields,
		get problem() {
			return problem;
		},
		async save() {
			const parsed = factFromFields(fields);
			if ("problem" in parsed) {
				problem = parsed.problem;
				return;
			}
			problem = undefined;
			await knowledge.saveFact(fact?.id, parsed.fact);
			if (knowledge.problem === undefined) knowledge.edit(undefined);
		},
	};
};
