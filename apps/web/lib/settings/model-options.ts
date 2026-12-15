import type { ModelServer, ServerReport } from "@yaa/contracts/model-servers";
import type { AgentReport } from "@yaa/contracts/providers";
import {
	type ModelChoice,
	modelChoice,
	modelChoiceKey,
} from "@yaa/contracts/settings";
import type { ModelOption } from "@yaa/plugin-api/ui";
import type { Option } from "@yaa/ui";

export type AgentSource = {
	id: string;
	title: string;
	report: AgentReport | undefined;
};

export type ServerSource = {
	server: ModelServer;
	report: ServerReport | undefined;
};

// Every model a one-shot can run on: each connected agent's, then each
// model server's that answers, as Settings names them.
export const modelList = (
	agents: readonly AgentSource[],
	servers: readonly ServerSource[],
): ModelOption[] => [
	...agents.flatMap(({ id, title, report }) =>
		report?.state === "connected"
			? report.models.map(({ value, label }) => ({
					choice: { provider: id, model: value },
					group: title,
					label,
					private: false,
				}))
			: [],
	),
	...servers.flatMap(({ server, report }) =>
		report?.state === "online"
			? report.models.map(({ value, label }) => ({
					choice: { server: server.id, model: value },
					group: server.name,
					label,
					private: server.local || server.private,
				}))
			: [],
	),
];

// A choice as people read it where the list does not have it: under the
// server's name where it is known, else under its ids.
export const choiceOption = (
	choice: ModelChoice,
	servers: readonly Pick<ModelServer, "id" | "name">[],
): Option => ({
	value: modelChoiceKey(choice),
	group:
		"server" in choice
			? (servers.find(({ id }) => id === choice.server)?.name ??
				"Removed server")
			: choice.provider,
	label: choice.model,
});

// The choices of a model setting. A chosen model that is not among them,
// as before the agents and servers are checked or while a server is off,
// is listed too, so the control shows what is set.
export const modelOptions = (
	list: readonly ModelOption[],
	chosen: unknown,
	servers: readonly Pick<ModelServer, "id" | "name">[],
) => {
	const choices = new Map<string, ModelChoice>();
	const options: Option[] = [];
	for (const { choice, group, label } of list) {
		choices.set(modelChoiceKey(choice), choice);
		options.push({ value: modelChoiceKey(choice), group, label });
	}
	const set = modelChoice.safeParse(chosen);
	const value = set.success ? modelChoiceKey(set.data) : "";
	if (set.success && !choices.has(value)) {
		choices.set(value, set.data);
		options.push(choiceOption(set.data, servers));
	}
	return { value, options, choose: (picked: string) => choices.get(picked) };
};
