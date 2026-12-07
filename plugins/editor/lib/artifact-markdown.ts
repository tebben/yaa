import { type ArtifactKind, artifactLanguage } from "@yaa/contracts/artifacts";

// A fence longer than any run of backticks in the text, so the text cannot
// close it.
const fence = (text: string) => {
	const longest = Math.max(
		2,
		...[...text.matchAll(/`+/g)].map(([run]) => run.length),
	);
	return "`".repeat(longest + 1);
};

// The Markdown that shows a text artifact in the read view: Markdown as it
// is, a Mermaid diagram drawn, and any other text as code in its language.
export const artifactMarkdown = (
	kind: Extract<ArtifactKind, "markdown" | "diagram" | "text">,
	file: string,
	text: string,
): string => {
	if (kind === "markdown") return text;
	const language = kind === "diagram" ? "mermaid" : artifactLanguage(file);
	const marks = fence(text);
	return `${marks}${language}\n${text}\n${marks}\n`;
};
