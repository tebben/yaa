import type { Option } from "./option.ts";

// The options whose label or value holds the typed text, case aside; all
// of them for no text.
export const filterOptions = (
	options: readonly Option[],
	text: string,
): readonly Option[] => {
	const typed = text.trim().toLowerCase();
	if (typed === "") return options;
	return options.filter(
		(option) =>
			option.label.toLowerCase().includes(typed) ||
			option.value.toLowerCase().includes(typed),
	);
};
