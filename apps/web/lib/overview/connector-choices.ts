import type { ProjectConnectorConfig } from "@yaa/contracts/connectors";
import type { PluginConnector } from "@yaa/contracts/plugin-manifest";
import { type MergeMethod, mergeMethod } from "@yaa/contracts/source-control";

// The words of each merge method, as the pull request's merge asks for them.
export const MERGE_METHOD_LABELS: Record<MergeMethod, string> = {
	merge: "Merge commit",
	squash: "Squash",
	rebase: "Rebase",
};

// The merge method a project has when it chose none.
const DEFAULT_METHOD: MergeMethod = "merge";

// What a project's connector config says of the choices its settings page
// edits.
export const readChoices = (config: ProjectConnectorConfig) => {
	const method = mergeMethod.safeParse(config.config["mergeMethod"]);
	const target = config.config["targetBranch"];
	return {
		tracker: config.issueTracker,
		method: method.success ? method.data : DEFAULT_METHOD,
		target: typeof target === "string" && target !== "" ? target : undefined,
	};
};

// The issue trackers a project can choose: those that serve any repository,
// such as Jira, and the one that serves the host of its `origin`, so a
// GitHub project is offered GitHub issues and not GitLab's. The tracker
// already chosen stays on the list.
export const eligibleTrackers = (
	connectors: readonly PluginConnector[],
	originConnector: string | undefined,
	chosen: string | null,
): PluginConnector[] =>
	connectors.filter(
		({ id, categories }) =>
			categories.includes("issue-tracker") &&
			(!categories.includes("source-control") ||
				id === originConnector ||
				id === chosen),
	);

// A config with the one choice changed; `undefined` takes the choice away.
export const withChoice = (
	config: ProjectConnectorConfig,
	choice:
		| { kind: "tracker"; connector: string | null }
		| { kind: "method"; method: MergeMethod }
		| { kind: "target"; branch: string | undefined },
): ProjectConnectorConfig => {
	if (choice.kind === "tracker") {
		return { ...config, issueTracker: choice.connector };
	}
	const next = { ...config.config };
	if (choice.kind === "method") {
		next["mergeMethod"] = choice.method;
	} else if (choice.branch === undefined) {
		delete next["targetBranch"];
	} else {
		next["targetBranch"] = choice.branch;
	}
	return { ...config, config: next };
};
