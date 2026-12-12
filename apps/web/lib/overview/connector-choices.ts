import type { ProjectConnectorConfig } from "@yaa/contracts/connectors";
import {
	type GenerateTask,
	generateKey,
} from "@yaa/contracts/generate-override";
import { readIssueDrafting } from "@yaa/contracts/new-issue";
import {
	type NotificationEvent,
	notifyKey,
	readNotifyOverrides,
} from "@yaa/contracts/notifications";
import type { PluginConnector } from "@yaa/contracts/plugin-manifest";
import { DEFAULT_AGENT_KEY, readDefaultAgent } from "@yaa/contracts/providers";
import type { ModelChoice } from "@yaa/contracts/settings";
import { type MergeMethod, mergeMethod } from "@yaa/contracts/source-control";
import { readBranchNaming } from "@yaa/contracts/worktree-name";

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
		branchName: readBranchNaming(config.config),
		issueDrafting: readIssueDrafting(config.config),
		defaultAgent: readDefaultAgent(config.config),
		notify: readNotifyOverrides(config.config),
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

// Where a tracker's value for one of the fields it asks of each project is
// kept in a project's config.
export const projectFieldKey = (connector: string, key: string): string =>
	`${connector}.${key}`;

// The text a project has for each field its tracker asks of it, as typed.
export const readFields = (
	config: ProjectConnectorConfig,
	connector: PluginConnector,
): Record<string, string> =>
	Object.fromEntries(
		(connector.projectFields ?? []).map(({ key }) => {
			const value = config.config[projectFieldKey(connector.id, key)];
			return [key, typeof value === "string" ? value : ""];
		}),
	);

// A config with the one choice changed; `undefined` takes the choice away.
export const withChoice = (
	config: ProjectConnectorConfig,
	choice:
		| { kind: "tracker"; connector: string | null }
		| { kind: "method"; method: MergeMethod }
		| { kind: "target"; branch: string | undefined }
		| { kind: "field"; name: string; text: string }
		| { kind: "branchAuto"; enabled: boolean }
		| { kind: "issueTemplates"; enabled: boolean }
		| { kind: "defaultAgent"; provider: string | undefined }
		| { kind: "notify"; event: NotificationEvent; on: boolean | undefined }
		| { kind: "model"; task: GenerateTask; model: ModelChoice | null }
		| { kind: "prompt"; task: GenerateTask; text: string },
): ProjectConnectorConfig => {
	if (choice.kind === "tracker") {
		return { ...config, issueTracker: choice.connector };
	}
	const next = { ...config.config };
	if (choice.kind === "method") {
		next["mergeMethod"] = choice.method;
	} else if (choice.kind === "field") {
		if (choice.text.trim() === "") {
			delete next[choice.name];
		} else {
			next[choice.name] = choice.text.trim();
		}
	} else if (choice.kind === "branchAuto") {
		if (choice.enabled) next["branchName.auto"] = true;
		else delete next["branchName.auto"];
	} else if (choice.kind === "issueTemplates") {
		if (choice.enabled) delete next["issue.templates"];
		else next["issue.templates"] = false;
	} else if (choice.kind === "defaultAgent") {
		if (choice.provider === undefined) delete next[DEFAULT_AGENT_KEY];
		else next[DEFAULT_AGENT_KEY] = choice.provider;
	} else if (choice.kind === "notify") {
		const key = notifyKey(choice.event);
		if (choice.on === undefined) delete next[key];
		else next[key] = choice.on;
	} else if (choice.kind === "model") {
		const key = generateKey(choice.task, "model");
		if (choice.model === null) delete next[key];
		else next[key] = choice.model;
	} else if (choice.kind === "prompt") {
		const key = generateKey(choice.task, "prompt");
		if (choice.text.trim() === "") delete next[key];
		else next[key] = choice.text;
	} else if (choice.branch === undefined) {
		delete next["targetBranch"];
	} else {
		next["targetBranch"] = choice.branch;
	}
	return { ...config, config: next };
};
