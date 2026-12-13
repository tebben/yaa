import type { KbSource, Passage, SearchResult, Space } from "@yaa/contracts/kb";

// What yaa-kb prints: plain text, columns padded, for a terminal and for
// grep.

const table = (rows: readonly (readonly string[])[]): string => {
	const widths = rows.reduce<number[]>(
		(max, row) =>
			row.map((cell, index) => Math.max(max[index] ?? 0, cell.length)),
		[],
	);
	return rows
		.map((row) =>
			row
				.map((cell, index) =>
					index === row.length - 1 ? cell : cell.padEnd(widths[index] ?? 0),
				)
				.join("  "),
		)
		.join("\n");
};

export const formatSpaces = (spaces: readonly Space[]): string =>
	table([
		["SPACE", "DOCUMENTS", "FACTS", "READ BY", "NAME"],
		...spaces.map((space) => [
			space.id,
			String(space.documents),
			String(space.facts),
			space.privacy === "local" ? "you only" : "you and agents",
			space.name,
		]),
	]);

const when = (at: number | null) =>
	at === null
		? "never"
		: new Date(at).toISOString().slice(0, 16).replace("T", " ");

export const formatSources = (sources: readonly KbSource[]): string =>
	sources.length === 0
		? "No space follows a source."
		: table([
				["SOURCE", "SPACE", "MODE", "DOCUMENTS", "READ", "NAME"],
				...sources.map((source) => [
					String(source.id),
					source.space,
					source.mode,
					String(source.documents),
					source.error === null
						? when(source.syncedAt)
						: `failed: ${source.error}`,
					source.name,
				]),
			]);

const pages = ({ pageFrom, pageTo }: Passage) =>
	pageFrom === null
		? ""
		: pageFrom === pageTo || pageTo === null
			? `, p. ${pageFrom}`
			: `, pp. ${pageFrom}-${pageTo}`;

const indent = (text: string) => text.trim().replace(/\n/g, "\n    ");

// Facts first, then each passage under its document, page and section.
export const formatSearch = (result: SearchResult): string => {
	const parts: string[] = [];
	for (const { fact } of result.facts) {
		parts.push(
			`fact ${fact.id} · ${fact.space}\n  ${fact.title}\n    ${indent(fact.body)}`,
		);
	}
	for (const passage of result.passages) {
		const where = [passage.document.title, ...passage.headingPath].join(" › ");
		parts.push(
			`document ${passage.document.id}${pages(passage)} · ${passage.document.space}\n  ${where}\n    ${indent(passage.snippet.text)}`,
		);
	}
	if (parts.length === 0) return "Nothing found.";
	const how = result.semantic
		? "by keywords and meaning"
		: "by keywords; meaning joins once yaa's embedding model is downloaded";
	return `${parts.join("\n\n")}\n\n${result.facts.length} facts, ${result.passages.length} passages, ${how}, in ${Math.round(result.tookMs)} ms`;
};
