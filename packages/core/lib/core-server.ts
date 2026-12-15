import { coreProtocol } from "@yaa/contracts/core-protocol";
import type { KeybindingsState } from "@yaa/contracts/keybindings";
import { errorData, type Logger } from "@yaa/contracts/log";
import type {
	KbCommandState,
	PickTarget,
	ServiceState,
} from "@yaa/contracts/process-control";
import { readDefaultAgent } from "@yaa/contracts/providers";
import { createServer, type Server } from "@yaa/contracts/server";
import type { AgentContext } from "./agents/agent-context.ts";
import type { AgentInspector } from "./agents/agent-inspector.ts";
import { createAgentRequests } from "./agents/agent-requests.ts";
import type { AgentSessions } from "./agents/agent-sessions.ts";
import { latestNpmVersion } from "./agents/latest-version.ts";
import { createProviderCommand } from "./agents/provider-command.ts";
import type { ProviderStatuses } from "./agents/provider-statuses.ts";
import { createAnnotationRequests } from "./annotations/annotation-requests.ts";
import type { Annotations } from "./annotations/annotations.ts";
import type { Artifacts } from "./artifacts/artifacts.ts";
import type { Bots } from "./bots/bots.ts";
import { createConnectorRequests } from "./connectors/connector-requests.ts";
import type { ConnectorsService } from "./connectors/connectors-service.ts";
import type { Doctor } from "./doctor/doctor.ts";
import type { WorktreeRequestHandlers } from "./files/worktree-requests.ts";
import type { WorktreeWatches } from "./files/worktree-watches.ts";
import type { GeneratedText } from "./generate/generated-text.ts";
import type { GitRequestHandlers } from "./git/git-requests.ts";
import type { KbHandlers } from "./kb/kb-requests.ts";
import type { RecentLogs } from "./log/recent-logs.ts";
import { createModelServerRequests } from "./models/model-server-requests.ts";
import type { ModelServers } from "./models/model-servers.ts";
import type { IssueDrafts } from "./new-issue/issue-drafts.ts";
import { createNewIssueRequests } from "./new-issue/new-issue-requests.ts";
import type { Notifier } from "./notifications/notifier.ts";
import type { PluginManager } from "./plugins/plugins.ts";
import { createProjectRequests } from "./projects/project-requests.ts";
import type { Projects } from "./projects/projects.ts";
import type { Worktrees } from "./projects/worktrees.ts";
import { createReviewRequests } from "./review/review-requests.ts";
import type { Reviews } from "./review/reviews.ts";
import type { TextSearch } from "./search/text-search.ts";
import type { Settings } from "./settings/settings.ts";
import type { SettingsFile } from "./settings/watch-settings-file.ts";
import type { StateTracker } from "./state/state-tracker.ts";
import type { DoctorStore } from "./storage/doctor-store.ts";
import type { MenuStore } from "./storage/menu-store.ts";
import type { NewIssueStore } from "./storage/new-issue-store.ts";
import type { OverviewStore } from "./storage/overview-store.ts";
import type { PlaceStore } from "./storage/place-store.ts";
import type { PluginAppStore } from "./storage/plugin-app-store.ts";
import type { PluginProjectStore } from "./storage/plugin-project-store.ts";
import type { SceneStore } from "./storage/scene-store.ts";
import type { UsageStore } from "./storage/usage-store.ts";
import type { ViewStore } from "./storage/view-store.ts";
import { createTerminalRequests } from "./terminals/terminal-requests.ts";
import type { Terminals } from "./terminals/terminals.ts";
import type { Themes } from "./themes/themes.ts";
import type { Updates } from "./updates/updates.ts";
import type { PriceSource } from "./usage/price-source.ts";
import { createQuotaRequests } from "./usage/quota-requests.ts";
import type { Quotas } from "./usage/quotas.ts";
import { createUsageRequests } from "./usage/usage-requests.ts";
import type { Triggers } from "./workflows/triggers.ts";
import { createWorkflowRequests } from "./workflows/workflow-requests.ts";
import type { Workflows } from "./workflows/workflows.ts";

export type CoreServerOptions = {
	// The Knowledge section's requests, which yaa-kb makes too.
	kbRequests: KbHandlers;
	log: Logger;
	rendererLog: Logger;
	recentLogs: RecentLogs;
	settings: Settings;
	keybindings: SettingsFile<KeybindingsState>;
	views: ViewStore;
	overview: OverviewStore;
	pluginProjectStore: PluginProjectStore;
	usage: UsageStore;
	prices: PriceSource;
	quotas: Quotas;
	place: PlaceStore;
	menu: MenuStore;
	scenes: SceneStore;
	pluginAppStore: PluginAppStore;
	plugins: PluginManager;
	agents: AgentSessions;
	artifacts: Artifacts;
	agentContext: AgentContext;
	agentInspector: AgentInspector;
	annotations: Annotations;
	reviews: Reviews;
	workflows: Workflows;
	triggers: Triggers;
	bots: Bots;
	generate: Pick<
		GeneratedText,
		"worktreeName" | "reviewSummary" | "issueDraft" | "workflowChange"
	>;
	newIssues: NewIssueStore;
	issueDrafts: IssueDrafts;
	projects: Projects;
	worktrees: Worktrees;
	states: StateTracker;
	terminals: Terminals;
	pick(target: PickTarget): Promise<string[]>;
	// Puts text on the system's clipboard through main.
	copy(text: string): void;
	// Quits the app and stops the core, background or not.
	quit(): void;
	// How the core runs, and the yaa-kb command.
	service: {
		state(): Promise<ServiceState>;
		installKbCommand(): Promise<KbCommandState>;
	};
	worktreeRequests: WorktreeRequestHandlers;
	gitRequests: GitRequestHandlers;
	watches: WorktreeWatches;
	search: TextSearch;
	updates: Updates;
	notifier: Notifier;
	connectors: ConnectorsService;
	providerStatuses: ProviderStatuses;
	doctor: Doctor;
	doctorStore: DoctorStore;
	themes: Themes;
	modelServers: ModelServers;
};

export const createCoreServer = ({
	kbRequests,
	log,
	rendererLog,
	settings,
	keybindings,
	views,
	overview,
	pluginProjectStore,
	usage,
	prices,
	quotas,
	place,
	menu,
	scenes,
	pluginAppStore,
	plugins,
	agents,
	artifacts,
	agentContext,
	agentInspector,
	annotations,
	reviews,
	workflows,
	triggers,
	bots,
	generate,
	newIssues,
	issueDrafts,
	projects,
	worktrees,
	states,
	terminals,
	pick,
	copy,
	quit,
	service,
	recentLogs,
	worktreeRequests,
	gitRequests,
	watches,
	search,
	updates,
	notifier,
	connectors,
	providerStatuses,
	doctor,
	doctorStore,
	themes,
	modelServers,
}: CoreServerOptions): Server<typeof coreProtocol> => {
	const hostOf = (worktree: string) =>
		projects.locate(worktree)?.project.ssh?.host;
	// A provider's sign-in or update ended: its agent is checked anew, here
	// and by the Agents page.
	const commandEnded = (worktree: string, provider: string) => {
		providerStatuses.recheck(provider, hostOf(worktree));
		server.emit("providers.commandEnded", { provider });
	};
	const server = createServer(
		coreProtocol,
		{
			...createProjectRequests({
				projects,
				worktrees,
				states,
				agents,
				generate,
			}),
			...createTerminalRequests({ terminals }),
			...createAgentRequests({
				agents,
				artifacts,
				issueDrafts,
				agentContext,
				agentInspector,
				providerStatuses,
				signIn: createProviderCommand({
					command: plugins.login,
					what: "sign in",
					terminals,
					ended: commandEnded,
				}),
				update: createProviderCommand({
					command: (provider) => plugins.update(provider)?.command,
					what: "update",
					terminals,
					ended: commandEnded,
				}),
				latest(provider) {
					const update = plugins.update(provider);
					if (update === undefined) {
						throw new Error(`The provider ${provider} says no way to update`);
					}
					return latestNpmVersion(update.npm);
				},
				host: hostOf,
				defaultAgent(worktree) {
					const project = projects.locate(worktree)?.project.id;
					return project === undefined
						? undefined
						: readDefaultAgent(connectors.projectConfig(project).config);
				},
			}),
			...createAnnotationRequests(annotations),
			...createReviewRequests(reviews, generate),
			...createWorkflowRequests(workflows, triggers, generate),
			"bots.list": async () => ({ bots: await bots.list() }),
			"bots.save": async ({ id, bot }) => ({ bot: await bots.save(id, bot) }),
			"bots.remove": ({ id }) => {
				bots.remove(id);
				return {};
			},
			"bots.channels": async () => ({ connectors: await bots.channels() }),
			...worktreeRequests,
			...gitRequests,
			...createUsageRequests(usage, prices),
			...createModelServerRequests(modelServers),
			...createQuotaRequests({
				quotas,
				host: hostOf,
				chat(worktree) {
					const active = agents.active(worktree);
					const info =
						active === undefined ? undefined : agents.sessionInfo(active);
					if (info === undefined) return undefined;
					const { provider, modelLabel } = info;
					return modelLabel === undefined
						? { provider }
						: { provider, model: modelLabel };
				},
			}),
			...createConnectorRequests(connectors),
			...createNewIssueRequests(newIssues, generate),
			...kbRequests,
			"doctor.check": async () => ({ items: await doctor.check() }),
			"doctor.firstRun": () => ({ firstRun: doctorStore.takeFirstRun() }),
			"themes.list": async () => ({ themes: await themes.list() }),
			"logs.recent": () => recentLogs.list(),
			"logs.write": ({ level, message }) => {
				rendererLog[level](message);
				return {};
			},
			"updates.get": () => ({ state: updates.state() }),
			"updates.check": () => {
				updates.check();
				return {};
			},
			"updates.install": () => {
				updates.install();
				return {};
			},
			"notifications.get": () => notifier.state(),
			"notifications.snooze": ({ minutes }) => {
				notifier.snooze(minutes);
				return {};
			},
			"notifications.resume": () => {
				notifier.resume();
				return {};
			},
			"settings.get": () => settings.current(),
			"settings.set": (change) => {
				settings.set(change);
				return {};
			},
			"keybindings.get": () => keybindings.current(),
			"views.get": ({ project }) => views.get(project),
			"views.save": (next) => {
				views.save(next.project, next.views);
				return {};
			},
			"overview.get": ({ project }) => ({
				layout: overview.get(project) ?? null,
			}),
			"overview.save": ({ project, layout }) => {
				overview.save(project, layout);
				return {};
			},
			"projectStorage.get": (at) => ({
				value: pluginProjectStore.get(at) ?? null,
			}),
			"projectStorage.set": ({ value, ...at }) => {
				pluginProjectStore.set(at, value);
				return {};
			},
			"views.activate": ({ worktree, view }) => {
				views.activate(worktree, view);
				return {};
			},
			"place.get": () => ({ place: place.get() ?? null }),
			"menu.getWidth": () => ({ width: menu.getWidth() ?? null }),
			"menu.saveWidth": ({ width }) => {
				menu.saveWidth(width);
				return {};
			},
			"menu.getFolded": () => ({ projects: [...menu.getFolded()] }),
			"menu.saveFolded": ({ project, folded }) => {
				menu.saveFolded(project, folded);
				return {};
			},
			"scenes.getOpen": () => ({ ids: [...scenes.getOpen()] }),
			"scenes.saveOpen": ({ ids }) => {
				scenes.saveOpen(ids);
				return {};
			},
			"place.save": (next) => {
				place.save(next);
				return {};
			},
			"place.visits": () => ({ visits: place.visits() }),
			"dialog.pickFolder": async ({ repository }) => ({
				path: (await pick(repository ? "repository" : "folder"))[0] ?? null,
			}),
			"dialog.pickFiles": async () => ({ paths: await pick("files") }),
			"clipboard.write": ({ text }) => {
				copy(text);
				return {};
			},
			"app.quit": () => {
				quit();
				return {};
			},
			"service.state": () => service.state(),
			"service.installKbCommand": () => service.installKbCommand(),
			"plugins.list": () => plugins.state(),
			"plugins.runCommand": async ({ command }) => {
				await plugins.runCommand(command);
				return {};
			},
			"plugins.reportUi": ({ plugin, error }) => {
				plugins.reportUi(plugin, error === undefined ? {} : { error });
				return {};
			},
			"plugins.call": ({ plugin, method, params }) =>
				plugins.call(plugin, method, params),
			"plugins.storageGet": (params) => ({
				value: pluginAppStore.get(params) ?? null,
			}),
			"plugins.storageSet": ({ plugin, key, value }) => {
				pluginAppStore.set({ plugin, key }, value);
				return {};
			},
		},
		{ onError: (error) => log.error("protocol error", errorData(error)) },
	);
	watches.onChange((worktree) => server.emit("files.changed", { worktree }));
	search.onMatches((found) => server.emit("search.matches", found));
	agentContext.onChange(() => server.emit("context.changed", {}));
	recentLogs.onAdd((line) => server.emit("logs.added", line));
	settings.onChange((state) => server.emit("settings.changed", state));
	keybindings.onChange((state) => server.emit("keybindings.changed", state));
	const projectsChanged = () =>
		server.emit("projects.changed", { projects: projects.list() });
	projects.onChange(projectsChanged);
	worktrees.onChange(projectsChanged);
	states.onChange(() =>
		server.emit("worktrees.statesChanged", {
			states: states.states(),
			details: states.details(),
			runs: states.runs(),
		}),
	);
	terminals.onOutput((output) => server.emit("terminals.output", output));
	terminals.onChange((worktree) =>
		server.emit("terminals.changed", {
			worktree,
			terminals: terminals.list(worktree),
		}),
	);
	updates.onChange((state) => server.emit("updates.changed", { state }));
	plugins.onChange((state) => server.emit("plugins.changed", state));
	themes.onChange(() => server.emit("themes.changed", {}));
	return server;
};
