import type { FileProblem } from "@yaa/contracts/file-problem";
import { type SettingDefinitions, settingSpecs } from "@yaa/contracts/settings";
import * as z from "zod";
import { issueProblems } from "./issue-problems.ts";
import { parseJson } from "./parse-json.ts";

const settingsObject = z.record(z.string(), z.unknown());

// Whether a project or a worktree may set the setting for itself.
export const isLayered = (schema: z.ZodDefault) =>
	settingSpecs.get(schema)?.scope !== "app";

// A settings file's text to the values it sets: each setting is checked on
// its own, so one bad value is left out without losing the rest of the
// file. A project's or worktree's file (`layer`) cannot set the settings
// that are the app's alone.
export const checkSettings = (
	definitions: SettingDefinitions,
	text: string | undefined,
	layer = false,
) => {
	const problems: FileProblem[] = [];
	const accepted: Record<string, unknown> = {};
	const parsed = parseJson(text);
	if (parsed.kind === "invalid") problems.push(parsed.problem);
	if (parsed.kind === "json") {
		const file = settingsObject.safeParse(parsed.data);
		if (!file.success) {
			problems.push({ path: [], message: "Expected a JSON object" });
		} else {
			for (const [key, value] of Object.entries(file.data)) {
				const schema = Object.hasOwn(definitions, key)
					? definitions[key]
					: undefined;
				if (schema === undefined) {
					problems.push({ path: [key], message: "Unknown setting" });
					continue;
				}
				if (layer && !isLayered(schema)) {
					problems.push({
						path: [key],
						message: "Set for the whole app only, in settings.json",
					});
					continue;
				}
				const result = schema.safeParse(value);
				if (result.success) accepted[key] = value;
				else problems.push(...issueProblems([key], result.error));
			}
		}
	}
	return { values: accepted, problems };
};

// settings.json to values, a rejected or missing one falling back to its
// default, and the keys the file sets.
export const resolveSettings = <D extends SettingDefinitions>(
	definitions: D,
	text: string | undefined,
) => {
	const { values, problems } = checkSettings(definitions, text);
	return {
		values: z.object(definitions).parse(values),
		problems,
		set: Object.keys(values),
	};
};
