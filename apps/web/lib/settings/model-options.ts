import type { AgentReport } from "@yaa/contracts/providers";
import { type ModelChoice, modelChoice } from "@yaa/contracts/settings";
import type { Option } from "@yaa/ui";

const encode = ({ provider, model }: ModelChoice) =>
	JSON.stringify([provider, model]);

// The choices of a model setting: each connected agent's models. A chosen
// model that is not among them, as before the agents are checked, is listed
// by its ids, so the control shows what is set.
export const modelOptions = (
	agents: readonly {
		id: string;
		title: string;
		report: AgentReport | undefined;
	}[],
	chosen: unknown,
) => {
	const choices = new Map<string, ModelChoice>();
	const options: Option[] = [];
	const add = (choice: ModelChoice, label: string) => {
		choices.set(encode(choice), choice);
		options.push({ value: encode(choice), label });
	};
	for (const { id, title, report } of agents) {
		if (report?.state !== "connected") continue;
		for (const { value, label } of report.models) {
			add({ provider: id, model: value }, `${title} · ${label}`);
		}
	}
	const set = modelChoice.safeParse(chosen);
	const value = set.success ? encode(set.data) : "";
	if (set.success && !choices.has(value)) {
		add(set.data, `${set.data.provider} · ${set.data.model}`);
	}
	return { value, options, choose: (picked: string) => choices.get(picked) };
};
