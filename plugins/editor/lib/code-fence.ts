// Code as a markdown fenced block in `language`, its fence longer than any
// run of backticks in it, so pasted in a message or an issue it shows as
// written.
export const codeFence = (code: string, language: string) => {
	const longest = Math.max(
		0,
		...[...code.matchAll(/`+/g)].map(([run]) => run.length),
	);
	const fence = "`".repeat(Math.max(3, longest + 1));
	const info = language === "plaintext" ? "" : language;
	return `${fence}${info}\n${code}${code.endsWith("\n") ? "" : "\n"}${fence}`;
};
