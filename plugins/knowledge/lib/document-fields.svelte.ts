import type { KbDocument } from "@yaa/contracts/kb";
import { dayText, parseDay, parseTags } from "../format.ts";
import type { Knowledge } from "./knowledge.svelte.ts";

// A document's editable details as typed, each saved on its own when its
// field is left; a value that is unchanged or not valid is not sent.
export const createDocumentFields = (
	knowledge: Knowledge,
	document: KbDocument,
) => {
	const fields = $state({
		title: document.title,
		date: dayText(document.date),
		tags: document.tags.map((tag) => tag.name).join(", "),
	});
	const { id } = document;
	return {
		fields,
		saveTitle() {
			const title = fields.title.trim();
			if (title !== "" && title !== document.title)
				void knowledge.updateDocument({ id, title });
		},
		saveDate() {
			const date = parseDay(fields.date);
			if (date !== undefined && date !== document.date)
				void knowledge.updateDocument({ id, date });
		},
		saveTags() {
			void knowledge.updateDocument({ id, tags: parseTags(fields.tags) });
		},
	};
};

// Enter in a one-line field leaves it, which saves it.
export const leaveOnEnter = (event: KeyboardEvent) => {
	if (event.key === "Enter" && event.currentTarget instanceof HTMLElement)
		event.currentTarget.blur();
};
