import type { GenerateTask } from "@yaa/contracts/generate-override";
import {
	coreSettings,
	type ModelChoice,
	modelChoice,
} from "@yaa/contracts/settings";

type GlobalKeys = {
	model: "generate.branchModel" | "generate.issueModel";
	prompt: "generate.branchPrompt" | "generate.issuePrompt";
};

// Where Settings → Generated text keeps each task's model and prompt.
const KEYS: Record<GenerateTask, GlobalKeys> = {
	branchName: {
		model: "generate.branchModel",
		prompt: "generate.branchPrompt",
	},
	issue: { model: "generate.issueModel", prompt: "generate.issuePrompt" },
};

export type GeneratedDefault = { model: ModelChoice | null; prompt: string };

// The model and prompt a project uses for each task when it chooses none:
// those of Generated text, or their defaults.
export const generatedDefaults = (
	values: Readonly<Record<string, unknown>> | undefined,
): Record<GenerateTask, GeneratedDefault> => {
	const read = ({ model, prompt }: GlobalKeys): GeneratedDefault => {
		const picked = modelChoice.safeParse(values?.[model]);
		const text = values?.[prompt];
		return {
			model: picked.success ? picked.data : null,
			prompt:
				typeof text === "string" ? text : coreSettings[prompt].parse(undefined),
		};
	};
	return { branchName: read(KEYS.branchName), issue: read(KEYS.issue) };
};
