import { parseJson } from "./parse-json.ts";

const isObject = (data: unknown): data is Record<string, unknown> =>
	typeof data === "object" && data !== null && !Array.isArray(data);

// A settings file, `name`, with one setting changed, or taken out when
// `value` is undefined. Everything else in the file stays, unknown keys
// included. A file that does not parse is the user's to fix: it throws
// rather than write over it.
export const editSettingsText = (
	name: string,
	text: string | undefined,
	key: string,
	value: unknown,
): string => {
	const parsed = parseJson(text);
	if (parsed.kind === "invalid") {
		throw new Error(
			`${name} does not parse (${parsed.problem.message}); fix it first`,
		);
	}
	const file = parsed.kind === "empty" ? {} : parsed.data;
	if (!isObject(file)) {
		throw new Error(`${name} is not a JSON object; fix it first`);
	}
	const { [key]: _old, ...rest } = file;
	const next = value === undefined ? rest : { ...file, [key]: value };
	return `${JSON.stringify(next, null, "\t")}\n`;
};

// Settings that were dropped, and ones that moved to another key.
const REMOVED = ["appearance.menuWidth", "generate.knowledgeModel"];
const RENAMED: Readonly<Record<string, string>> = {
	"editor.vim": "keyboard.vim",
	"editor.vimEscape": "keyboard.vimEscape",
	"editor.vimEscapeTimeout": "keyboard.vimEscapeTimeout",
};

// settings.json as an earlier version wrote it, brought to today's keys: a
// renamed setting keeps its value and its place, unless the file has the new
// key already. A file with nothing to change, or that does not parse, comes
// back as it is.
export const migrateSettingsText = (text: string | undefined) => {
	const parsed = parseJson(text);
	if (parsed.kind !== "json" || !isObject(parsed.data)) return text;
	const file = parsed.data;
	const stale = (key: string) =>
		REMOVED.includes(key) || Object.hasOwn(RENAMED, key);
	if (!Object.keys(file).some(stale)) return text;
	const next: Record<string, unknown> = {};
	for (const [key, value] of Object.entries(file)) {
		if (REMOVED.includes(key)) continue;
		const renamed = Object.hasOwn(RENAMED, key) ? RENAMED[key] : undefined;
		if (renamed === undefined) next[key] = value;
		else if (!Object.hasOwn(file, renamed)) next[renamed] = value;
	}
	return `${JSON.stringify(next, null, "\t")}\n`;
};
