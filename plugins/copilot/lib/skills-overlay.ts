import * as z from "zod";

// What leaves skills out of one Copilot session: the CLI takes no flag for
// it, only `disabledSkills` in the settings.json of its home folder
// (`COPILOT_HOME`), so the agent module runs it in a folder of its own that
// links to the user's and holds a settings.json of its own
// (docs/decisions/0040-switching-mcp-servers-and-skills.md).

// The files of the user's Copilot folder the overlay does not link to: the
// settings it writes itself, and the lock the CLI takes on them.
export const OWN_ENTRIES: ReadonlySet<string> = new Set([
	"settings.json",
	"settings.json.lock",
]);

// JSON with comments and trailing commas, as the CLI writes its files.
export const parseJsonc = (text: string): unknown => {
	let out = "";
	let index = 0;
	while (index < text.length) {
		const char = text[index] ?? "";
		const next = text[index + 1];
		if (char === '"') {
			const start = index;
			index += 1;
			while (index < text.length && text[index] !== '"') {
				index += text[index] === "\\" ? 2 : 1;
			}
			index += 1;
			out += text.slice(start, index);
		} else if (char === "/" && next === "/") {
			while (index < text.length && text[index] !== "\n") index += 1;
		} else if (char === "/" && next === "*") {
			const end = text.indexOf("*/", index + 2);
			index = end === -1 ? text.length : end + 2;
		} else {
			out += char;
			index += 1;
		}
	}
	return JSON.parse(out.replace(/,(\s*[}\]])/g, "$1"));
};

const strings = (value: unknown): string[] =>
	Array.isArray(value)
		? value.filter((item): item is string => typeof item === "string")
		: [];

// The overlay's settings.json: the user's settings, `skills` added to the
// ones they switched off, and the shared skills folder `agentsSkills`
// (`~/.agents/skills`) listed, since the CLI reads it only from its default
// home. `user` is the text of the user's settings.json, if there is one.
export const overlaySettings = (
	user: string | undefined,
	skills: readonly string[],
	agentsSkills: string,
): string => {
	const settings = z
		.record(z.string(), z.unknown())
		.parse(user === undefined || user.trim() === "" ? {} : parseJsonc(user));
	const directories = strings(settings["skillDirectories"]);
	return `${JSON.stringify(
		{
			...settings,
			disabledSkills: [
				...new Set([...strings(settings["disabledSkills"]), ...skills]),
			],
			skillDirectories: directories.includes(agentsSkills)
				? directories
				: [...directories, agentsSkills],
		},
		null,
		2,
	)}\n`;
};
