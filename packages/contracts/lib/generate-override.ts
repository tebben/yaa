import { type ModelChoice, modelChoice } from "./settings/setting-spec.ts";

// The generated texts whose model and prompt a project can choose over
// Settings → Generated text (docs/spec/05-agents-chat.md), by the prefix of
// their keys in the project's config.
export type GenerateTask = "branchName" | "issue";

export type GenerateOverride = {
	model: ModelChoice | undefined;
	prompt: string | undefined;
};

// The key of a task's model or prompt in a project's config.
export const generateKey = (task: GenerateTask, what: "model" | "prompt") =>
	`${task}.${what}`;

// A project's model and prompt for the task; a blank prompt or a model that
// does not parse is no choice.
export const readGenerateOverride = (
	config: Readonly<Record<string, unknown>>,
	task: GenerateTask,
): GenerateOverride => {
	const model = modelChoice.safeParse(config[generateKey(task, "model")]);
	const prompt = config[generateKey(task, "prompt")];
	return {
		model: model.success ? model.data : undefined,
		prompt:
			typeof prompt === "string" && prompt.trim() !== "" ? prompt : undefined,
	};
};
