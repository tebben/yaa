import type { SQLInputValue } from "node:sqlite";
import type { DocumentFilter } from "@yaa/contracts/kb";

const placeholders = (values: readonly unknown[]) =>
	values.map(() => "?").join(", ");

// A filter as SQL conditions on `documents d`, each starting with AND, and
// their parameters in order. Empty when nothing narrows.
export const filterSql = (
	filter: DocumentFilter,
): { sql: string; params: SQLInputValue[] } => {
	const parts: string[] = [];
	const params: SQLInputValue[] = [];
	const any = (
		column: string,
		values: readonly SQLInputValue[] | undefined,
	) => {
		if (values === undefined || values.length === 0) return;
		parts.push(`AND ${column} IN (${placeholders(values)})`);
		params.push(...values);
	};
	any("d.kind", filter.kinds);
	any("d.language", filter.languages);
	any("d.source", filter.sources);
	const { tags, from, to } = filter;
	if (tags !== undefined && tags.length > 0) {
		parts.push(
			`AND EXISTS (SELECT 1 FROM json_each(d.tags) WHERE value IN (${placeholders(tags)}))`,
		);
		params.push(...tags);
	}
	if (from !== undefined) {
		parts.push("AND d.date >= ?");
		params.push(from);
	}
	if (to !== undefined) {
		parts.push("AND d.date < ?");
		params.push(to);
	}
	return { sql: parts.join(" "), params };
};
