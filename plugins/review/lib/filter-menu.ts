import type { FindingAxis } from "@yaa/contracts/annotations";
import { AXES, axisTitle } from "@yaa/contracts/review-report";
import { type ListAuthor, type ListFilter, NO_FILTER } from "./review-list.ts";

const AUTHORS: readonly [ListAuthor, string][] = [
	["you", "You"],
	["agent", "The agent"],
	["reviewer", "Reviewers"],
];
const CLEAR = "clear";

// The filter's menu: an axis or an author each, ticked while it narrows the
// list, with how many it has; and a way back to everything.
export const filterItems = (
	filter: ListFilter,
	count: {
		axis(axis: FindingAxis): number;
		author(author: ListAuthor): number;
	},
) => [
	...AXES.map((axis) => ({
		value: `axis:${axis}`,
		label: `${filter.axes.has(axis) ? "✓ " : ""}${axisTitle[axis]}`,
		detail: String(count.axis(axis)),
	})),
	...AUTHORS.map(([author, label]) => ({
		value: `author:${author}`,
		label: `${filter.authors.has(author) ? "✓ " : ""}${label}`,
		detail: String(count.author(author)),
	})),
	...(filter.axes.size > 0 || filter.authors.size > 0
		? [{ value: CLEAR, label: "Show everything" }]
		: []),
];

const toggled = <T>(set: ReadonlySet<T>, value: T) => {
	const next = new Set(set);
	if (!next.delete(value)) next.add(value);
	return next;
};

// The filter after one of the menu's items is chosen.
export const chooseFilter = (filter: ListFilter, value: string): ListFilter => {
	const axis = AXES.find((one) => `axis:${one}` === value);
	const author = AUTHORS.find(([one]) => `author:${one}` === value);
	if (value === CLEAR) return NO_FILTER;
	if (axis) return { ...filter, axes: toggled(filter.axes, axis) };
	if (author) {
		return { ...filter, authors: toggled(filter.authors, author[0]) };
	}
	return filter;
};
