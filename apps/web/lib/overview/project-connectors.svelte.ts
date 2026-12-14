import type { ProjectConnectorConfig } from "@yaa/contracts/connectors";
import { errorMessage } from "@yaa/contracts/errors";
import {
	type IssueScope,
	issueTrackerProtocol,
} from "@yaa/contracts/issue-tracker";
import type { PluginConnector } from "@yaa/contracts/plugin-manifest";
import type { Project } from "@yaa/contracts/projects";
import type { MergeMethod } from "@yaa/contracts/source-control";
import { SvelteMap } from "svelte/reactivity";
import type { CoreClient } from "../core-connection.ts";
import {
	eligibleTrackers,
	projectFieldKey,
	readFields,
	withChoice,
} from "./connector-choices.ts";

const scopeResult = issueTrackerProtocol.requests["issues.scope"].result;

type ProjectConnectorsOptions = {
	client: CoreClient;
	// Every connector the loaded plugins contribute.
	connectors(): Promise<readonly PluginConnector[]>;
	project(id: string): Project | undefined;
	// Brings the panel to the project's overview.
	showPanel(project: string, panel: string): void;
	// Shows the project's overview.
	openProject(project: string): void;
	report(message: string): void;
};

// A project's connector choices, which its page in the settings screen edits:
// the issue tracker, merge method and target branch, and what they are
// chosen from (docs/spec/04-connectors.md).
export const createProjectConnectors = ({
	client,
	connectors,
	project,
	showPanel,
	openProject,
	report,
}: ProjectConnectorsOptions) => {
	const configs = new SvelteMap<string, ProjectConnectorConfig>();
	// The connector that serves each project's `origin`, if one does.
	const origins = new SvelteMap<string, string | undefined>();
	const branches = new SvelteMap<string, readonly string[]>();
	const requested = new Set<string>();
	// What each project's tracker answers select; a change asks again.
	const scopes = new SvelteMap<string, IssueScope | "failed">();
	const scopesAsked = new Set<string>();
	let list = $state.raw<readonly PluginConnector[]>([]);
	const fail = (reason: unknown) =>
		report(`Connectors: ${errorMessage(reason)}`);

	const forgetScope = (id: string) => {
		scopesAsked.delete(id);
		scopes.delete(id);
	};

	connectors().then((all) => {
		list = all;
	}, fail);
	client.subscribe(
		"connectors.projectConfigChanged",
		({ project: id, config }) => {
			configs.set(id, config);
			forgetScope(id);
		},
	);

	// Asks core once for what a project's page shows.
	const load = (id: string) => {
		if (requested.has(id)) return;
		requested.add(id);
		const failed = (reason: unknown) => {
			requested.delete(id);
			fail(reason);
		};
		client
			.request("connectors.projectConfig", { project: id })
			.then((config) => {
				if (!configs.has(id)) configs.set(id, config);
			}, failed);
		client
			.request("connectors.resolveSourceControl", { project: id })
			.then(({ match }) => origins.set(id, match?.connector), failed);
		client.request("projects.branches", { id }).then(
			(found) =>
				branches.set(
					id,
					found.branches.filter((branch) => !branch.startsWith("origin/")),
				),
			failed,
		);
	};

	const change = (id: string, choice: Parameters<typeof withChoice>[1]) => {
		const config = configs.get(id);
		if (config === undefined) return;
		client
			.request("connectors.setProjectConfig", {
				project: id,
				config: withChoice(config, choice),
			})
			.then(() => {
				if (choice.kind !== "tracker" || choice.connector === null) return;
				const panel = list.find(
					({ id: connector }) => connector === choice.connector,
				)?.issuePanels?.project;
				if (panel !== undefined) showPanel(id, panel);
			}, fail);
	};

	// The project's choices, read on first asking; undefined until they are.
	const config = (id: string): ProjectConnectorConfig | undefined => {
		load(id);
		return configs.get(id);
	};

	const trackerOf = (id: string): PluginConnector | undefined => {
		const tracker = config(id)?.issueTracker;
		return list.find((connector) => connector.id === tracker);
	};

	// Asks the signed-in tracker once what the project's answers select;
	// a change of the answers asks again.
	const scope = (id: string): IssueScope | "failed" | undefined => {
		const tracker = trackerOf(id);
		const current = configs.get(id);
		if (tracker === undefined || current === undefined) return undefined;
		if (!scopesAsked.has(id)) {
			scopesAsked.add(id);
			client
				.request("connectors.call", {
					connector: tracker.id,
					method: "issues.scope",
					params: { project: readFields(current, tracker) },
				})
				.then((reply) => {
					if (!scopesAsked.has(id)) return;
					if (!reply.ok) {
						scopes.set(id, "failed");
						fail(reply.message);
						return;
					}
					const parsed = scopeResult.safeParse(reply.result);
					scopes.set(id, parsed.success ? parsed.data : "failed");
					if (!parsed.success) fail(parsed.error);
				}, fail);
		}
		return scopes.get(id);
	};

	return {
		config,
		scope,
		// The connector serving the project's issues, once both are read.
		trackerOf,
		// Shows the project's overview with its tracker's panel.
		openOverview(id: string) {
			openProject(id);
			const panel = trackerOf(id)?.issuePanels?.project;
			if (panel !== undefined) showPanel(id, panel);
		},
		// What the project can choose as its issue tracker.
		trackers(id: string): PluginConnector[] {
			return eligibleTrackers(
				list,
				origins.get(id),
				configs.get(id)?.issueTracker ?? null,
			);
		},
		// What the project can choose as its issue tracker, once read.
		async eligible(id: string): Promise<PluginConnector[]> {
			const [all, { match }, current] = await Promise.all([
				connectors(),
				client.request("connectors.resolveSourceControl", { project: id }),
				client.request("connectors.projectConfig", { project: id }),
			]);
			return eligibleTrackers(all, match?.connector, current.issueTracker);
		},
		// The project's local branches, which requests can be opened against.
		branches: (id: string): readonly string[] => branches.get(id) ?? [],
		defaultBranch: (id: string) => project(id)?.defaultBranch,
		setTracker: (id: string, connector: string | null) =>
			change(id, { kind: "tracker", connector }),
		setMethod: (id: string, method: MergeMethod) =>
			change(id, { kind: "method", method }),
		setTarget: (id: string, branch: string | undefined) =>
			change(id, { kind: "target", branch }),
		// One of the fields the chosen tracker asks of the project.
		setField: (id: string, connector: string, key: string, text: string) =>
			change(id, {
				kind: "field",
				name: projectFieldKey(connector, key),
				text,
			}),
		setBranchAuto: (id: string, enabled: boolean) =>
			change(id, { kind: "branchAuto", enabled }),
		setIssueTemplates: (id: string, enabled: boolean) =>
			change(id, { kind: "issueTemplates", enabled }),
		// The agent the project's new chats start with; undefined asks.
		setDefaultAgent: (id: string, provider: string | undefined) =>
			change(id, { kind: "defaultAgent", provider }),
	};
};

export type ProjectConnectors = ReturnType<typeof createProjectConnectors>;
