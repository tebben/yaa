import type { ExtractedFileInput } from "@yaa/plugin-api";

// A CSV file as one table block, as the knowledge base keeps tables: a row
// a line, the first the header, cells joined by " | ". Quoted fields keep
// their commas; the quotes go.
export const csvTable = (text: string): ExtractedFileInput => {
	const rows = text
		.split(/\r?\n/)
		.filter((line) => line.trim() !== "")
		.map((line) => fields(line).join(" | "));
	return rows.length === 0
		? { blocks: [] }
		: {
				blocks: [
					{ type: "table", text: rows.join("\n"), level: 0, page: null },
				],
			};
};

const fields = (line: string): string[] =>
	[...line.matchAll(/("(?:[^"]|"")*"|[^,]*)(?:,|$)/g)]
		.slice(0, -1)
		.map(([, field = ""]) =>
			field.startsWith('"')
				? field.slice(1, -1).replaceAll('""', '"').trim()
				: field.trim(),
		);
