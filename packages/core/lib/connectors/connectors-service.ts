import {
	type ConnectorCallResult,
	type ConnectorCategory,
	ConnectorError,
	type ConnectorReport,
	type ProjectConnectorConfig,
} from "@yaa/contracts/connectors";
import { errorMessage } from "@yaa/contracts/errors";
import type { IssueTrackerMatch } from "@yaa/contracts/issue-tracker";
import type { Logger } from "@yaa/contracts/log";
import type { PluginConnector } from "@yaa/contracts/plugin-manifest";
import type { Project } from "@yaa/contracts/projects";
import type {
	ChangeRequestTerms,
	RepoTarget,
	SourceControlMatch,
} from "@yaa/contracts/source-control";
import type { ProjectConnectorStore } from "../storage/project-connector-store.ts";
import type { Terminals } from "../terminals/terminals.ts";
import {
	type CacheChangedEvent,
	createConnectorCache,
} from "./connector-cache.ts";
import { matchSourceControlConnector, parseRemoteUrl } from "./remote.ts";

export type ConnectorPlugins = {
	connectorDef(id: string): PluginConnector | undefined;
	connectorDefs(): PluginConnector[];
	connectorStatus(id: string): Promise<ConnectorReport>;
	connectorSignIn(
		id: string,
		values: Record<string, string>,
	): Promise<ConnectorReport>;
	connectorSignOut(id: string): Promise<ConnectorReport>;
	connectorCall(
		id: string,
		method: string,
		params: unknown,
	): Promise<ConnectorCallResult>;
};

export type ConnectorsServiceOptions = {
	plugins: ConnectorPlugins;
	git: { remoteUrl(dir: string, remote?: string): Promise<string | undefined> };
	projects: { list(): readonly Project[] };
	terminals: Pick<Terminals, "task">;
	projectConnectors: ProjectConnectorStore;
	log: Logger;
	onCacheChanged(event: CacheChangedEvent): void;
	onProjectConfigChanged(event: {
		project: string;
		config: ProjectConnectorConfig;
	}): void;
};

const DEFAULT_TERMS: ChangeRequestTerms = {
	singular: "pull request",
	plural: "pull requests",
	short: "PR",
};

const syntheticRepo = (
	project: Project,
	remoteUrl: string | undefined,
): RepoTarget => ({
	host: "demo.local",
	owner: "demo",
	name: project.name,
	fullPath: `demo/${project.name}`,
	remoteUrl: remoteUrl ?? project.path,
});

// Core connector service: inspects connectors, manages terminal/form sign-in,
// resolves each project's source-control connector from its `origin` remote and
// CLI hosts, and owns the shared per-repository polling cache.
export const createConnectorsService = ({
	plugins,
	git,
	projects,
	terminals,
	projectConnectors,
	log,
	onCacheChanged,
	onProjectConfigChanged,
}: ConnectorsServiceOptions) => {
	const knownHosts = new Map<string, readonly string[]>();

	const cache = createConnectorCache({
		fetch: (connector, method, params) =>
			plugins.connectorCall(connector, method, params),
		onChange: onCacheChanged,
		log,
	});

	const recordHosts = (connector: string, report: ConnectorReport) => {
		if (report.state !== "connected" && report.state !== "signed-out") return;
		if (report.hosts === undefined) return;
		knownHosts.set(
			connector,
			report.hosts
				.filter(({ state }) => state === "connected")
				.map(({ host }) => host),
		);
	};

	const inspect = async (connector: string): Promise<ConnectorReport> => {
		try {
			const report = await plugins.connectorStatus(connector);
			recordHosts(connector, report);
			return report;
		} catch (error) {
			return { state: "failed", problem: errorMessage(error) };
		}
	};

	const runTerminalAuth = (
		connector: string,
		worktree: string,
		title: string,
		command: string,
	) => {
		const terminal = terminals.task(worktree, title);
		terminal.print(`$ ${command}`);
		void terminal
			.run({ command, signal: new AbortController().signal, line: () => {} })
			.then(({ problem }) => {
				terminal.print(
					problem === undefined
						? "Done. Check the connector again in Settings."
						: `Failed: ${problem}`,
				);
				knownHosts.delete(connector);
				cache.clearRateLimits(connector);
				cache.invalidate({ connector });
			});
		return { kind: "terminal" as const, terminal: terminal.id };
	};

	// The project and what its `origin` remote says of its repository.
	const originOf = async (projectId: string) => {
		const project = projects.list().find(({ id }) => id === projectId);
		if (project === undefined) throw new Error(`No project ${projectId}`);
		const remoteUrl = await git.remoteUrl(project.path);
		return {
			project,
			remoteUrl,
			parsed: remoteUrl === undefined ? undefined : parseRemoteUrl(remoteUrl),
		};
	};

	// The repository a chosen connector reads: the remote's, or for the fake
	// connector a made-up one.
	const repoFor = (
		connector: string,
		project: Project,
		remoteUrl: string | undefined,
		parsed: RepoTarget | undefined,
	) =>
		parsed ??
		(connector === "fake-connector"
			? syntheticRepo(project, remoteUrl)
			: undefined);

	return {
		inspect,
		async signIn({
			connector,
			worktree,
			values,
		}: {
			connector: string;
			worktree?: string | undefined;
			values?: Record<string, string> | undefined;
		}) {
			const def = plugins.connectorDef(connector);
			if (def === undefined) {
				throw new Error(`No connector ${connector}`);
			}
			if (def.auth.kind === "terminal") {
				if (worktree === undefined) {
					throw new Error("Open a worktree to sign in via terminal");
				}
				return runTerminalAuth(
					connector,
					worktree,
					`${def.title} sign in`,
					def.auth.login,
				);
			}
			const report = await plugins.connectorSignIn(connector, values ?? {});
			recordHosts(connector, report);
			cache.clearRateLimits(connector);
			cache.invalidate({ connector });
			return { kind: "report" as const, report };
		},
		async signOut({
			connector,
			worktree,
		}: {
			connector: string;
			worktree?: string | undefined;
		}) {
			const def = plugins.connectorDef(connector);
			if (def === undefined) {
				throw new Error(`No connector ${connector}`);
			}
			if (def.auth.kind === "terminal") {
				if (def.auth.logout === undefined) {
					throw new Error(`Connector ${connector} names no sign-out command`);
				}
				if (worktree === undefined) {
					throw new Error("Open a worktree to sign out via terminal");
				}
				return runTerminalAuth(
					connector,
					worktree,
					`${def.title} sign out`,
					def.auth.logout,
				);
			}
			const report = await plugins.connectorSignOut(connector);
			knownHosts.delete(connector);
			cache.clearRateLimits(connector);
			cache.invalidate({ connector });
			return { kind: "report" as const, report };
		},
		async call({
			connector,
			method,
			params,
		}: {
			connector: string;
			method: string;
			params: unknown;
		}): Promise<{ result: unknown }> {
			const reply = await plugins.connectorCall(connector, method, params);
			if (!reply.ok) {
				throw new ConnectorError(reply.kind, reply.message, reply.retryAfterMs);
			}
			return { result: reply.result };
		},
		// The connectors of a category the loaded plugins contribute.
		ofCategory: (category: ConnectorCategory): PluginConnector[] =>
			plugins
				.connectorDefs()
				.filter(({ categories }) => categories.includes(category)),
		rawCall: (connector: string, method: string, params: unknown) =>
			plugins.connectorCall(connector, method, params),
		projectConfig: (projectId: string): ProjectConnectorConfig =>
			projectConnectors.get(projectId),
		// The project's answers to the connector's `projectFields`, such as
		// Jira's project keys, by field.
		projectAnswers(
			projectId: string,
			connector: string,
		): Record<string, string> {
			const prefix = `${connector}.`;
			return Object.fromEntries(
				Object.entries(projectConnectors.get(projectId).config).flatMap(
					([key, value]) =>
						key.startsWith(prefix) && typeof value === "string"
							? [[key.slice(prefix.length), value]]
							: [],
				),
			);
		},
		setProjectConfig(projectId: string, config: ProjectConnectorConfig): void {
			projectConnectors.set(projectId, config);
			onProjectConfigChanged({ project: projectId, config });
		},
		async resolveIssueTracker(
			projectId: string,
		): Promise<IssueTrackerMatch | null> {
			const { project, remoteUrl, parsed } = await originOf(projectId);
			const chosen = projectConnectors.get(projectId).issueTracker;
			if (chosen === null) return null;
			const def = plugins.connectorDef(chosen);
			if (def === undefined || !def.categories.includes("issue-tracker")) {
				return null;
			}
			// A tracker that is no host's, such as Jira, reads no repository, so a
			// project whose remote is none still has it.
			const repo = def.categories.includes("source-control")
				? repoFor(def.id, project, remoteUrl, parsed)
				: (parsed ?? syntheticRepo(project, remoteUrl));
			return repo === undefined ? null : { connector: def.id, repo };
		},
		async resolveSourceControl(
			projectId: string,
		): Promise<SourceControlMatch | null> {
			const { project, remoteUrl, parsed } = await originOf(projectId);
			const override = projectConnectors.get(projectId);

			if (override.sourceControl !== null) {
				const def = plugins.connectorDef(override.sourceControl);
				if (def === undefined || !def.categories.includes("source-control")) {
					return null;
				}
				const repo = repoFor(def.id, project, remoteUrl, parsed);
				if (repo === undefined) return null;
				return {
					connector: def.id,
					repo,
					terms: def.terms ?? DEFAULT_TERMS,
				};
			}

			if (parsed === undefined) return null;
			if (parsed.host !== "github.com" && parsed.host !== "gitlab.com") {
				for (const id of ["gitlab", "github"]) {
					if (!knownHosts.has(id) && plugins.connectorDef(id) !== undefined) {
						await inspect(id);
					}
				}
			}
			const matched = matchSourceControlConnector(parsed, {
				github: knownHosts.get("github") ?? [],
				gitlab: knownHosts.get("gitlab") ?? [],
			});
			if (matched === undefined) return null;
			const def = plugins.connectorDef(matched);
			if (def === undefined) return null;
			return {
				connector: def.id,
				repo: parsed,
				terms: def.terms ?? DEFAULT_TERMS,
			};
		},
		cache,
		shutdown: () => cache.shutdown(),
	};
};

export type ConnectorsService = ReturnType<typeof createConnectorsService>;
