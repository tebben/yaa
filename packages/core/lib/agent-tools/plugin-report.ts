import type { LogRecord } from "@yaa/contracts/log";
import type { PluginCheck } from "@yaa/contracts/plugins";
import { formatPluginProblems } from "../plugins/resolve-plugins.ts";

// What a check and the type check found, in the words the agent reads. Each
// problem names what went wrong; without one, the report says the plugin
// runs.
export const checkReport = (
	id: string,
	check: PluginCheck,
	typeErrors: readonly string[],
): string => {
	if (check.state === "missing") {
		return `There is no plugin folder ${check.path}.`;
	}
	if (check.state === "refused") {
		return `yaa does not load ${id}:\n${formatPluginProblems(check.problems)}`;
	}
	const { buildError, activationError, ui, revision } = check;
	const problems = [
		buildError === undefined
			? undefined
			: `Build failed, so the version before it still runs:\n${buildError}`,
		activationError === undefined
			? undefined
			: `The backend failed to activate:\n${activationError}`,
		ui?.error === undefined
			? undefined
			: `The UI failed in the window:\n${ui.error}`,
		typeErrors.length === 0
			? undefined
			: `Type errors, which do not stop the build:\n${typeErrors.join("\n")}`,
	].filter((problem) => problem !== undefined);
	if (problems.length > 0) return problems.join("\n\n");
	const shown =
		ui === undefined
			? " Its UI has not been shown since this version, so it is only known to build: ask the user to open its panel, then validate again."
			: "";
	return `${id} is built, loaded (revision ${revision}) and free of type errors.${shown}`;
};

// The plugin's lines among those core keeps: what it logged, and what core
// said about it.
export const pluginLogLines = (
	id: string,
	records: readonly LogRecord[],
	limit: number,
): string[] =>
	records
		.filter(
			({ data, message }) =>
				data?.["plugin"] === id || message.startsWith(`plugin ${id} `),
		)
		.slice(-limit)
		.map(({ at, level, message, data }) => {
			const { plugin: _, ...rest } = data ?? {};
			const details =
				Object.keys(rest).length === 0 ? "" : ` ${JSON.stringify(rest)}`;
			return `${new Date(at).toISOString()} ${level} ${message}${details}`;
		});
