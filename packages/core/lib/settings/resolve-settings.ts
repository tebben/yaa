import type { FileProblem } from "@yaa/contracts/file-problem";
import {
	type SettingDefinitions,
	type SettingLayer,
	scopeAllows,
	settingSpecs,
} from "@yaa/contracts/settings";
import * as z from "zod";
import { issueProblems } from "./issue-problems.ts";
import { parseJson } from "./parse-json.ts";

const settingsObject = z.record(z.string(), z.unknown());

// Whether a project's or a worktree's file may set the setting.
export const isLayered = (schema: z.ZodDefault, kind: SettingLayer["kind"]) =>
	scopeAllows(settingSpecs.get(schema), kind);

const tooDeep = (kind: SettingLayer["kind"]) =>
	kind === "project"
		? "Set for the whole app only, in settings.json"
		: "Set for the whole app or a project, not a worktree";

// A settings file's text to the values it sets: each setting is checked on
// its own, so one bad value is left out without losing the rest of the
// file. A project's or worktree's file (`layer`) sets only the settings
// whose scope reaches it.
export const checkSettings = (
	definitions: SettingDefinitions,
	text: string | undefined,
	layer?: SettingLayer["kind"],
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
				if (layer !== undefined && !isLayered(schema, layer)) {
					problems.push({ path: [key], message: tooDeep(layer) });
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
