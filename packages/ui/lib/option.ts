// One of the values a choice offers, with its text. Options with a group
// are listed under its name, and the chosen one shows as "group · label".
export type Option = { value: string; label: string; group?: string };

export type OptionRun = {
	group: string | undefined;
	options: readonly Option[];
};

// The options in runs of the same group, in their order.
export const optionRuns = (options: readonly Option[]): OptionRun[] => {
	const runs: { group: string | undefined; options: Option[] }[] = [];
	for (const option of options) {
		const last = runs.at(-1);
		if (last !== undefined && last.group === option.group) {
			last.options.push(option);
		} else {
			runs.push({ group: option.group, options: [option] });
		}
	}
	return runs;
};

// How a chosen option reads where its group's heading is not in sight.
export const optionText = (option: Option): string =>
	option.group === undefined
		? option.label
		: `${option.group} · ${option.label}`;
