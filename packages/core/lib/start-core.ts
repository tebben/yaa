import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import type { McpServer } from "@modelcontextprotocol/server";
import { coreEvent } from "@yaa/contracts/core-events";
import { KB_CLIENT_PRINCIPAL, projectPrincipal } from "@yaa/contracts/kb";
import { kbUserProtocol } from "@yaa/contracts/kb-protocol";
import { createLogger, errorData, type LogRecord } from "@yaa/contracts/log";
import type { Notification } from "@yaa/contracts/notifications";
import { pluginSettingDefinitions } from "@yaa/contracts/plugin-manifest";
import type {
	ChildProcess,
	PickTarget,
	PluginBuild,
} from "@yaa/contracts/process-control";
import type { Port } from "@yaa/contracts/protocol";
import { createServer } from "@yaa/contracts/server";
import { coreSettings } from "@yaa/contracts/settings";
import type { UpdateState } from "@yaa/contracts/updates";
import { readBranchNaming } from "@yaa/contracts/worktree-name";
import { pluginTools } from "./agent-tools/plugin-tools.ts";
import { createToolServer } from "./agent-tools/tool-server.ts";
import { createWorktreeTools } from "./agent-tools/worktree-tools.ts";
import { createYaaTools } from "./agent-tools/yaa-tools.ts";
import { createAgentContext } from "./agents/agent-context.ts";
import { createAgentInspector } from "./agents/agent-inspector.ts";
import { nodeLaunch } from "./agents/agent-launch.ts";
import { startAgentOn } from "./agents/agent-process.ts";
import { createAgentSessions } from "./agents/agent-sessions.ts";
import { createOneShot } from "./agents/one-shot.ts";
import { createProviderStatuses } from "./agents/provider-statuses.ts";
import { createScratchAgents } from "./agents/scratch-agents.ts";
import { createAnnotations } from "./annotations/annotations.ts";
import { createArtifactStore } from "./artifacts/artifact-store.ts";
import { artifactTools } from "./artifacts/artifact-tools.ts";
import { createArtifacts } from "./artifacts/artifacts.ts";
import { createBots } from "./bots/bots.ts";
import { createConnectorsService } from "./connectors/connectors-service.ts";
import { createMergeWatcher } from "./connectors/merge-watcher.ts";
import { createRequestSync } from "./connectors/request-sync.ts";
import { createCoreServer } from "./core-server.ts";
import { createDoctor } from "./doctor/doctor.ts";
import { createEventBus } from "./events/event-bus.ts";
import { noRequestsSeen, requestEvents } from "./events/request-events.ts";
import { createWorktreeFiles } from "./files/file-operations.ts";
import { createWorktreeRequests } from "./files/worktree-requests.ts";
import { createWorktreeWatches } from "./files/worktree-watches.ts";
import { createGeneratedText } from "./generate/generated-text.ts";
import { createGitRequests } from "./git/git-requests.ts";
import { createGitService } from "./git/git-service.ts";
import { createKbRequests } from "./kb/kb-requests.ts";
import { createKbSources } from "./kb/kb-sources.ts";
import {
	kbClientServer,
	kbTools,
	projectReader,
	readerKnowledge,
} from "./kb/kb-tools.ts";
import {
	contributionsOf,
	createKnowledge,
	spaceProject,
} from "./kb/knowledge.ts";
import { createPluginKb } from "./kb/plugin-kb.ts";
import { openLogFile } from "./log/log-file.ts";
import { createRecentLogs } from "./log/recent-logs.ts";
import {
	createHostPrograms,
	type HostPrograms,
} from "./machine/host-programs.ts";
import { localMachine } from "./machine/local-machine.ts";
import { createMachines } from "./machine/machines.ts";
import { createComplete } from "./models/complete.ts";
import { createModelServers } from "./models/model-servers.ts";
import { createIssueDrafts } from "./new-issue/issue-drafts.ts";
import { createDraftTrackers, issueTools } from "./new-issue/issue-tools.ts";
import { createNotifier } from "./notifications/notifier.ts";
import { createHostRequests } from "./plugins/host-requests.ts";
import { createPluginManager } from "./plugins/plugins.ts";
import { createProjects } from "./projects/projects.ts";
import { createWorktrees } from "./projects/worktrees.ts";
import { reviewSessionEvent } from "./review/review-events.ts";
import { createReviewHost } from "./review/review-host.ts";
import { hasReviewSkillIn } from "./review/review-skill.ts";
import { reviewTools } from "./review/review-tools.ts";
import { createReviews } from "./review/reviews.ts";
import { createTextSearch } from "./search/text-search.ts";
import { createKbCommand } from "./service/kb-command.ts";
import { projectConfigSettings } from "./settings/project-config-settings.ts";
import { resolveKeybindings } from "./settings/resolve-keybindings.ts";
import { createSettings } from "./settings/settings.ts";
import { watchSettingsFile } from "./settings/watch-settings-file.ts";
import { createStateTracker } from "./state/state-tracker.ts";
import { copyFilesOn } from "./steps/copy-files.ts";
import { readStepsOn } from "./steps/read-steps.ts";
import { createStepsRunner } from "./steps/worktree-steps.ts";
import { createAnnotationStore } from "./storage/annotation-store.ts";
import { createBotStore } from "./storage/bot-store.ts";
import { createChatStore } from "./storage/chat-store.ts";
import { createContextStore } from "./storage/context-store.ts";
import { openDatabase } from "./storage/database.ts";
import { createDoctorStore } from "./storage/doctor-store.ts";
import { createEventLog } from "./storage/event-log.ts";
import { createMenuStore } from "./storage/menu-store.ts";
import { createModelServerStore } from "./storage/model-server-store.ts";
import { createNewIssueStore } from "./storage/new-issue-store.ts";
import { createOverviewStore } from "./storage/overview-store.ts";
import { createPlaceStore } from "./storage/place-store.ts";
import { createPluginAppStore } from "./storage/plugin-app-store.ts";
import { createPluginProjectStore } from "./storage/plugin-project-store.ts";
import { createPluginStore } from "./storage/plugin-store.ts";
import { createProjectConnectorStore } from "./storage/project-connector-store.ts";
import { createReviewStore } from "./storage/review-store.ts";
import { createSceneStore } from "./storage/scene-store.ts";
import { createSecretStore, type Keyring } from "./storage/secret-store.ts";
import { createUsageStore } from "./storage/usage-store.ts";
import { createViewStore } from "./storage/view-store.ts";
import { createWorkflowArmingStore } from "./storage/workflow-arming-store.ts";
import { createWorkflowOffStore } from "./storage/workflow-off-store.ts";
import { createWorkflowRunStore } from "./storage/workflow-run-store.ts";
import { createTerminals } from "./terminals/terminals.ts";
import { createThemes } from "./themes/themes.ts";
import { createUpdates } from "./updates/updates.ts";
import { createPriceSource } from "./usage/price-source.ts";
import { createQuotas } from "./usage/quotas.ts";
import { createUsageRecorder } from "./usage/usage-recorder.ts";
import { triggeredInputs } from "./workflows/trigger-match.ts";
import { createTriggers } from "./workflows/triggers.ts";
import { createWorkflowHost } from "./workflows/workflow-host.ts";
import { workflowTools } from "./workflows/workflow-tools.ts";
import { createWorkflows } from "./workflows/workflows.ts";

// The setting that is yaa's own MCP server in the MCP and skills lists.
const YAA_TOOLS = "agents.yaaTools" satisfies keyof typeof coreSettings;

export type CoreOptions = {
	dataDir: string;
	logDir: string;
	// The built-in plugins, the dev-only ones built apart in dev mode, and
	// the user's own.
	pluginsDir: string;
	devPluginsDir: string | undefined;
	userPluginsDir: string;
	pluginBuild: PluginBuild;
	// The program an agent starts to reach yaa's tools.
	mcpBridge: string;
	// The bundled ripgrep, which text search runs.
	ripgrepPath: string;
	// sqlite-vec's loadable extension, for the knowledge base.
	vecExtension: string;
	dev: boolean;
	// Asks main to fork or stop a child process; its port arrives through
	// `attachChild` with the same id.
	requestChild(child: ChildProcess, id: number): void;
	stopChild(child: ChildProcess): void;
	// Shows the system's folder picker through main.
	pick(target: PickTarget): Promise<string[]>;
	// Shows a path in the system's file manager through main.
	reveal(path: string, open: boolean): void;
	// Puts text on the system's clipboard through main.
	copy(text: string): void;
	// The paths of the files another app put on the clipboard, through main.
	copiedFiles(): Promise<string[]>;
	// Shows a notification through main, replacing the worktree's last and
	// flashing the window if asked, and sets the app's badge.
	notify(notification: Notification, flash: boolean): void;
	badge(count: number): void;
	// The operating system's keyring, and the app's decryption of a secret
	// Electron's safeStorage kept before the core ran on its own.
	keyring: Keyring;
	legacySecret(ciphertext: string): Promise<string>;
	// Ask main to look for a release of the app, and to restart into it.
	checkForUpdate(): void;
	installUpdate(): void;
	// yaa-kb's bundle, and the command that starts yaa without a window,
	// which an installed yaa-kb runs when the core does not.
	kbCommand: { bundle: string; app: readonly string[] };
	// Whether the core runs on without the app and starts at login, at
	// start and on each change of the settings.
	background(keepRunning: boolean, startAtLogin: boolean): void;
	// Quits the app and stops the core.
	quit(): void;
};

export type Core = {
	connect(port: Port): void;
	attachChild(child: ChildProcess, port: Port, id: number): void;
	// How main says the app's own update stands.
	reportUpdate(state: UpdateState): void;
	// A line logged by another process.
	log(record: LogRecord): void;
	// How main says whether the window is in front.
	windowFocus(focused: boolean): void;
	// How main says whether the app runs in Chromium's sandbox.
	appSandbox(sandboxed: boolean): void;
	// How main says a notification was clicked, or the OS handed yaa a link.
	openLink(link: string): void;
	// yaa-kb's commands, and the MCP server `yaa-kb mcp` serves.
	connectKb(port: Port): void;
	kbMcp(): McpServer;
};

export const startCore = ({
	dataDir,
	logDir,
	pluginsDir,
	devPluginsDir,
	userPluginsDir,
	pluginBuild,
	mcpBridge,
	ripgrepPath,
	vecExtension,
	dev,
	requestChild,
	stopChild,
	pick,
	reveal,
	copy,
	copiedFiles,
	notify,
	badge,
	keyring,
	legacySecret,
	checkForUpdate,
	installUpdate,
	kbCommand,
	background,
	quit,
}: CoreOptions): Core => {
	const logFile = openLogFile({
		dir: logDir,
		level: dev ? "debug" : "info",
		...(dev ? { echo: (line: string) => console.log(line) } : {}),
	});
	const recentLogs = createRecentLogs();
	const write = (record: LogRecord) => {
		logFile.write(record);
		recentLogs.add(record);
	};
	const log = createLogger(write, "core");
	// Logged, then fatal: main forks a new core.
	process.on("uncaughtException", (error) => {
		log.error("uncaught exception", errorData(error));
		process.exit(1);
	});

	const db = openDatabase(join(dataDir, "yaa.db"));
	const states = createStateTracker(createEventLog(db, coreEvent));
	states.append({ type: "core.started", pid: process.pid });
	const keybindings = watchSettingsFile({
		dir: dataDir,
		name: "keybindings.json",
		resolve: resolveKeybindings,
		log,
	});
	// Each project's machine, told from the project list.
	const machines = createMachines({
		local: localMachine,
		// Asked only once a folder is used, after `projects` exists.
		listedHost: (dir) => projects.listedHost(dir),
	});
	process.on("exit", machines.shutdown);
	const machineAt = machines.at;
	// What agents need on each SSH host besides the project's files.
	const hostPrograms = new Map<string, HostPrograms>();
	const programsOn = (host: string) => {
		const known = hostPrograms.get(host);
		if (known !== undefined) return known;
		const made = createHostPrograms(machines.ssh(host), (path) =>
			localMachine.files.read(path),
		);
		hostPrograms.set(host, made);
		return made;
	};
	const filesAt = (dir: string) => machineAt(dir).files;
	const files = createWorktreeFiles(filesAt);
	const git = createGitService({ machineAt });
	const steps = createStepsRunner({
		git,
		// Used only once steps run, after `terminals` exists.
		terminals: { task: (id, title) => terminals.task(id, title) },
		events: states,
		log,
		read: readStepsOn(filesAt),
		copy: copyFilesOn(filesAt),
	});
	// Events only come once a client is there, after `server` exists.
	const bus = createEventBus({
		changed: () => server.emit("workflows.triggersChanged", {}),
		failed: (event, error) =>
			log.warn(`handling ${event.type} failed`, errorData(error)),
	});
	let seenRequests = noRequestsSeen();
	const worktrees = createWorktrees({
		db,
		git,
		onCreated: (project, worktree) =>
			bus.publish({
				type: "worktree.created",
				project,
				worktree: worktree.id,
				branch: worktree.branch,
				issue: worktree.issue ?? null,
			}),
		machineAt,
		claim: (dir, of) => machines.claim(dir, machines.hostAt(of)),
		// Read only once a worktree is gone, after `settings` exists.
		onRemoved: (id) => settings.forget({ kind: "worktree", id }),
		// Read only once a worktree is made, after `settings` exists.
		settings: (project) => ({
			"worktree.directory": settings.get("worktree.directory", { project }),
		}),
		steps,
	});
	const usage = createUsageStore(db);
	const prices = createPriceSource({
		file: join(dataDir, "model-prices.json"),
		log,
		// Prices are fetched only once a client reads usage, after `server`
		// exists.
		changed: () => server.emit("usage.pricesChanged", {}),
	});
	const usageRecorder = createUsageRecorder({
		store: usage,
		branch: git.currentBranch,
		tokenReport: (provider) => plugins.tokenReport(provider),
		requestUsage: (provider, worktree, request) =>
			plugins.usageLog(
				provider,
				request,
				projects.locate(worktree)?.project.ssh?.host,
			),
		// Work found interrupted at start is written once git has answered, and
		// any other ends once a client is there: `server` exists for both.
		changed: (worktree, project) =>
			server.emit("usage.changed", { worktree, project }),
		log,
	});
	// Limits are read only once a client asks, after `plugins` and `server`
	// exist.
	const quotas = createQuotas({
		providers: () =>
			plugins.plugins
				.flatMap((plugin) => plugin.contributes.providers)
				.filter(({ capabilities }) => capabilities.includes("quota"))
				.map(({ id }) => id),
		read: (provider, host) => plugins.quota(provider, host),
		changed: () => server.emit("usage.quotaChanged", {}),
		log,
	});
	const chatStore = createChatStore(db);
	const agents = createAgentSessions({
		start: startAgentOn(machineAt),
		context: (worktree, provider) =>
			agentContext.forSession(worktree, provider),
		// An SSH project's agent runs on the host, with the PATH of the user's
		// login shell there, so it finds what a terminal there finds.
		async launch(provider, cwd, off) {
			const host = machines.hostAt(cwd);
			if (host === undefined) return plugins.launchAgent(provider, cwd, off);
			const programs = programsOn(host);
			const how = await plugins.launchAgent(provider, cwd, off, {
				host,
				nodeLaunch: programs.nodeLaunch,
			});
			return { ...how, env: { PATH: await programs.path(), ...how.env } };
		},
		// A host that cannot run the bridge or forward its socket leaves the
		// session without yaa's tools, which the log says.
		openTools: (context) =>
			toolServer.open(context).catch((error: unknown) => {
				log
					.forWorktree(context.worktree)
					.warn("the agent runs without yaa's tools", errorData(error));
				return undefined;
			}),
		permissionModes: (provider) => plugins.permissionModes(provider),
		worktree: (id) => worktree(id),
		// Read only once an agent starts, after `settings` exists.
		defaultPermissionMode: (id) =>
			settings.get("agents.permissionMode", { worktree: id }),
		// A worktree with a mode of its own keeps the pick to itself; for the
		// others it becomes the default.
		savePermissionMode: (id, mode) => {
			if (worktree(id).permissionMode === undefined) {
				settings.set({ key: "agents.permissionMode", value: mode });
			} else {
				worktrees.setPermissionMode(id, mode);
			}
		},
		store: chatStore,
		record: states.append,
		unread: states.unread,
		worked: (work) => void usageRecorder.record(work),
		log,
		agentLog: createLogger(write, "agent"),
		// Sessions emit only after a client starts one, once `server` exists.
		emit: (event) => {
			server.emit("agent.event", event);
			reviewSessionEvent(reviews, event);
			workflows.sessionEvent(event);
			if (event.event.type === "turn.end") {
				void refreshConnectors(event.worktree);
				quotas.turnEnded(
					event.provider,
					projects.locate(event.worktree)?.project.ssh?.host,
				);
			}
			// The model a chat is on picks the limits that apply to it.
			if (event.event.type === "config") {
				server.emit("usage.quotaChanged", {});
			}
		},
		activated: (worktree, sessionId) => {
			server.emit("agent.activated", { worktree, sessionId });
			server.emit("usage.quotaChanged", {});
		},
	});
	const scratchAgents = createScratchAgents({
		launch: (provider, cwd, off) => plugins.launchAgent(provider, cwd, off),
		dir: join(dataDir, "agent-scratch"),
		log,
		agentLog: createLogger(write, "agent"),
		// The scratch folder is the app's own, on this machine.
		start: startAgentOn(() => localMachine),
	});
	// Checks run once a client or startup asks, after `plugins` and `server`
	// exist.
	const providerStatuses = createProviderStatuses({
		providers: () =>
			plugins.plugins.flatMap((plugin) =>
				plugin.contributes.providers.map(({ id }) => id),
			),
		check: (provider, host) => plugins.providerStatus(provider, host),
		changed: (host) =>
			server.emit("providers.changed", host === undefined ? {} : { host }),
		log,
	});
	// Settings checks this machine's agent anew.
	const agentInspector = createAgentInspector({
		status: (provider) => providerStatuses.check(provider, undefined),
		login: (provider) => plugins.login(provider),
		agents: scratchAgents,
	});
	const projectConnectors = createProjectConnectorStore(db);
	const oneShot = createOneShot({
		agents: scratchAgents,
		permissionModes: (provider) => plugins.permissionModes(provider),
	});
	const modelServers = createModelServers({
		store: createModelServerStore(db),
		keyring,
		// Read only once the list changes, after `server` and `knowledge`
		// exist.
		onChange: () => {
			server.emit("servers.changed", {});
			knowledge.serversChanged();
		},
	});
	const complete = createComplete({ oneShot, servers: modelServers });
	const generate = createGeneratedText({
		// Read only once a client asks for text, after `settings` exists.
		settings: (at) => settings.values(at),
		projectConfig: (project) => projectConnectors.get(project),
		// Read only once a client asks for a draft, after `projects` exists.
		projectPath(id) {
			const found = projects.list().find((project) => project.id === id);
			if (found === undefined) throw new Error(`No project ${id}`);
			return found.path;
		},
		complete: (choice, prompt) => complete(choice, prompt, []),
		git,
		files,
	});
	// Setup and teardown commands do not outlive the core. Main stops it with
	// SIGTERM, which would end it without the exit handlers.
	process.on("exit", steps.shutdown);
	process.on("exit", () => agents.shutdown());
	process.on("exit", scratchAgents.shutdown);
	process.on("exit", git.shutdown);
	process.on("SIGTERM", () => process.exit(0));
	const projects = createProjects({ db, git, home: homedir(), machines });
	const allWorktrees = () =>
		projects.list().flatMap((project) => project.worktrees);
	const worktree = (id: string) => {
		const found = projects.worktree(id);
		if (found === undefined) throw new Error(`No worktree ${id}`);
		return found;
	};
	const projectOf = (id: string) => {
		const found = projects.locate(id);
		if (found === undefined) throw new Error(`No worktree ${id}`);
		return found;
	};
	const watches = createWorktreeWatches({
		machineAt,
		pathOf: (id) => worktree(id).path,
		git,
		log,
	});
	const annotations = createAnnotations({
		store: createAnnotationStore(db),
		async read(id, source, path) {
			const root = worktree(id).path;
			const content = await (source === "worktree"
				? files.readText(root, path)
				: git.read(root, source, path));
			return content.kind === "text" ? content.text : undefined;
		},
		async send(id, text) {
			// A review's chat takes them, queued while its turn runs.
			if (reviews.has(id)) {
				await reviews.send(id, text, []);
				return;
			}
			const chat = agents.active(id);
			if (chat === undefined) {
				throw new Error("Start a chat to send the annotations to");
			}
			await agents.prompt(chat, text, []);
		},
		// Changes only follow a client's request or watch, once `server`
		// exists.
		changed: (id, list) =>
			server.emit("annotations.changed", {
				worktree: id,
				annotations: [...list],
			}),
	});
	// A branch switched in a watched worktree shows on the list.
	watches.onChange((id) => {
		worktrees.refreshBranch(id).catch((error: unknown) => {
			log
				.forWorktree(id)
				.warn("reading the worktree's branch failed", errorData(error));
		});
	});
	watches.onChange((id) => {
		annotations.refresh(id).catch((error: unknown) => {
			log
				.forWorktree(id)
				.warn("re-anchoring annotations failed", errorData(error));
		});
	});
	const terminals = createTerminals({ db, worktree, log, machineAt });
	process.on("exit", terminals.shutdown);
	const artifacts = createArtifacts({
		// Main serves the same folder (apps/desktop/lib/artifact-protocol.ts).
		store: createArtifactStore(
			join(dataDir, "artifacts"),
			// Agents write on this machine.
			localMachine.files,
		),
		chat: (id) => {
			const chat = agents.chat(id);
			return { events: chat.events, root: worktree(chat.worktree).path };
		},
		add: (id, event) => agents.add(id, event),
		folders: () => chatStore.artifactFolders(),
	});
	const sweepArtifacts = () =>
		artifacts.sweep().catch((error: unknown) => {
			log.warn("deleting unused artifacts failed", errorData(error));
		});
	void sweepArtifacts();
	// A deleted or archived worktree, one whose folder is being removed, or
	// one of a removed project, is watched no longer, and its agents and
	// terminals end. Only an archived or leaving one keeps its chats, and with
	// them their artifacts.
	const dropGone = () => {
		const all = allWorktrees();
		const leaving = worktrees.leaving();
		const listed = new Set(all.map(({ id }) => id));
		const inUse = new Set(
			all.flatMap(({ id, archived }) =>
				archived || leaving.has(id) ? [] : [id],
			),
		);
		watches.keep(inUse);
		agents.keep({ listed, inUse });
		terminals.keep({ listed, inUse });
		void sweepArtifacts();
	};
	projects.onChange(dropGone);
	const knowledge = createKnowledge({
		dataDir,
		vecExtension,
		request: (id) => requestChild("kb", id),
		stop: () => stopChild("kb"),
		write,
		log,
		projects: () => projects.list(),
		// Read only once the KB opens, after `bots` exists.
		bots: () => bots.spaces(),
		// What reads scans and summarises documents in the spaces that pick
		// an agent's or a model server's model (docs/spec/16-knowledge-base.md,
		// Ingest).
		complete: (model, prompt, images) =>
			complete(
				model,
				prompt,
				images.map((data, index) => ({
					type: "image",
					name: `page-${index + 1}.png`,
					mimeType: "image/png",
					data,
				})),
			),
		servers: () =>
			modelServers.list().map(({ id, name }) => ({
				id,
				name,
				private: modelServers.mayReadPrivate(id),
			})),
		plugins: () => plugins.plugins,
		extract: (extractor, name, base64) =>
			plugins.kbExtract(extractor, name, base64),
		ocr: (engine, png) => plugins.kbOcr(engine, png),
		fetch: (target, cursor, filter) => kbSources.fetch(target, cursor, filter),
		files: {
			list: (ref, subfolders) => kbSources.files.list(ref, subfolders),
			read: (ref, path) => kbSources.files.read(ref, path),
			settle: (params) => kbSources.files.settle(params),
		},
		// Sent only once a client asked for the KB, when `server` exists.
		onChange: (change) => server.emit("kb.changed", change),
		onIngested: (event) => {
			bus.publish({
				type: "kb.document.ingested",
				project: spaceProject(event.space),
				...event,
			});
			pluginKb
				.ingested(event)
				.catch((error: unknown) =>
					log.error("telling plugins of a document failed", errorData(error)),
				);
		},
		onSynced: (event) => {
			bus.publish({
				type: "kb.source.synced",
				project: spaceProject(event.space),
				...event,
			});
			pluginKb
				.synced(event)
				.catch((error: unknown) =>
					log.error("telling plugins of a sync failed", errorData(error)),
				);
		},
		onAccessAnswered: (event) =>
			pluginKb
				.accessAnswered(event)
				.catch((error: unknown) =>
					log.error(
						"telling a plugin the user's answer failed",
						errorData(error),
					),
				),
	});
	projects.onChange(knowledge.spacesChanged);
	const pluginKb = createPluginKb({
		knowledge,
		manifests: () => plugins.plugins,
		send: (plugin, event) => plugins.kbEvent(plugin, event),
	});
	worktrees.onChange(dropGone);
	// There from the first start, so that it can be watched.
	mkdirSync(userPluginsDir, { recursive: true });
	const pluginAppStore = createPluginAppStore(db);
	const secretStore = createSecretStore(db, keyring, legacySecret);
	const plugins = createPluginManager({
		roots: [
			// Built with the app; only dev mode has their sources.
			{ dir: pluginsDir, watch: dev, buildAtStart: false },
			...(devPluginsDir === undefined
				? []
				: [{ dir: devPluginsDir, watch: false, buildAtStart: false }]),
			{ dir: userPluginsDir, watch: true, buildAtStart: true },
		],
		dev,
		build: pluginBuild,
		log,
		requestHost: (id) => requestChild("plugin-host", id),
		stopHost: () => stopChild("plugin-host"),
		write,
		// A host runs only once a client or startup asks for a plugin, and
		// `server` exists before either hears from it.
		onEvent: (event) => server.emit("plugins.event", event),
		coreHandlers: {
			"secrets.status": () => secretStore.status(),
			"secrets.get": async ({ plugin, key }) => ({
				value: (await secretStore.get(plugin, key)) ?? null,
			}),
			"secrets.set": async ({ plugin, key, value }) => {
				await secretStore.set(plugin, key, value);
				return {};
			},
			"secrets.delete": async ({ plugin, key }) => {
				await secretStore.delete(plugin, key);
				return {};
			},
			"storage.get": ({ plugin, key }) => ({
				value: pluginAppStore.get({ plugin, key }) ?? null,
			}),
			"storage.set": ({ plugin, key, value }) => {
				pluginAppStore.set({ plugin, key }, value);
				return {};
			},
			"notifications.post": ({ plugin, ...notice }) => {
				notifier.post(plugin, notice);
				return {};
			},
			"connector.call": ({ connector, method, params }) =>
				connectors.rawCall(connector, method, params),
			...pluginKb.handlers,
			"events.publish": ({ plugin, name, project, data }) => {
				if (!plugins.publishes(plugin, name)) {
					throw new Error(
						`Plugin ${plugin} does not declare the event ${name} in workflowEvents`,
					);
				}
				if (
					project !== null &&
					!projects.list().some(({ id }) => id === project)
				) {
					throw new Error(`There is no project ${project}`);
				}
				bus.publish({ type: "plugin", plugin, name, project, data });
				return {};
			},
			// Steps run only once workflows exist.
			"workflow.step.log": ({ call, text }) => {
				workflows.stepLog(call, text);
				return {};
			},
			...createHostRequests((host) => {
				if (!projects.list().some((project) => project.ssh?.host === host)) {
					throw new Error(`No project is on ${host}`);
				}
				return { programs: programsOn(host), files: machines.ssh(host).files };
			}),
		},
		onLost: () => {
			pluginKb.reset();
			server.emit("plugins.reset", {});
			providerStatuses.refreshAll();
		},
	});
	process.on("exit", plugins.shutdown);
	plugins.onManifestsChanged(providerStatuses.refreshAll);
	plugins.onManifestsChanged(knowledge.pluginsChanged);
	machines.onChange((host) =>
		providerStatuses.hostChanged(
			host,
			machines.ssh(host).connection().state === "connected",
		),
	);
	// An agent's turn may have pushed, opened or merged a request or written on
	// an issue, which only polling would show; what the worktree's project
	// shows from its connectors is read again at once.
	const refreshConnectors = async (worktree: string) => {
		const project = projects.locate(worktree)?.project.id;
		if (project === undefined) return;
		const matches = await Promise.all([
			connectors.resolveSourceControl(project).catch(() => null),
			connectors.resolveIssueTracker(project).catch(() => null),
		]);
		for (const match of matches) {
			if (match === null) continue;
			connectors.cache.invalidate({
				connector: match.connector,
				repository: match.repo.fullPath,
			});
		}
	};
	const syncRequests = createRequestSync({
		snapshot: (connector, repository, resource) =>
			connectors.cache.snapshot(connector, repository, resource),
		invalidate: (filter) => connectors.cache.invalidate(filter),
	});
	const watchMerges = createMergeWatcher({
		projects: () => projects.list(),
		sourceControl: (project) => connectors.resolveSourceControl(project),
		markDone: ({ worktree, number, title }) =>
			states.append({
				type: "worktree.done.set",
				worktree,
				done: true,
				reason: `#${number} merged: ${title}`,
			}),
		record: (worktree, request) => worktrees.setRequest(worktree, request),
		// Fetched in the main checkout, which shows it fetching, so it and the
		// other checkouts offer to pull within seconds of the merge.
		merged: ({ worktrees: all, defaultBranch }) => {
			const main = all.find(({ index }) => index === 0);
			if (main === undefined) return;
			git
				.perform(
					main.path,
					{ kind: "fetch" },
					{
						defaultBranch,
						report: (task) =>
							server.emit("git.task", { worktree: main.id, task }),
					},
				)
				.catch((error: unknown) =>
					log.warn("Could not fetch after a merge", errorData(error)),
				);
		},
		// Read only after the first list, which comes once `notifier` exists.
		listed: (project, requests) => {
			notifier.listed(project, requests);
			const next = requestEvents(seenRequests, project, requests, Date.now());
			seenRequests = next.seen;
			for (const event of next.events) bus.publish(event);
		},
	});
	const connectors = createConnectorsService({
		plugins,
		git,
		projects,
		terminals,
		projectConnectors,
		log,
		onProjectConfigChanged: (event) =>
			server.emit("connectors.projectConfigChanged", event),
		onCacheChanged: (event) => {
			server.emit("connectors.cacheChanged", event);
			syncRequests(event);
			watchMerges(event).catch((error: unknown) =>
				log.warn("Could not check merged requests", errorData(error)),
			);
		},
	});
	process.on("exit", connectors.shutdown);
	const kbSources = createKbSources({
		connectors,
		projects: () => projects.list(),
		contributions: () => contributionsOf(plugins.plugins),
		fetchPlugin: (source, cursor) => plugins.kbFetch(source, cursor),
	});
	const providerTitle = (provider: string) =>
		plugins.plugins
			.flatMap((plugin) => plugin.contributes.providers)
			.find(({ id }) => id === provider)?.title ?? provider;
	const reviews = createReviews({
		store: createReviewStore(db),
		annotations,
		worktree(id) {
			const { project, worktree: found } = projectOf(id);
			return {
				path: found.path,
				target: project.defaultBranch,
				issue:
					found.issue === undefined
						? undefined
						: {
								key: found.issue.key,
								title: found.issue.title,
								url: found.issue.url,
							},
				bypass:
					(found.permissionMode ??
						settings.get("agents.permissionMode", {
							project: project.id,
							worktree: found.id,
						})) === "allow",
			};
		},
		git: {
			branchChanges: git.branchChanges,
			subjectsSince: git.subjectsSince,
			diffBetween: git.diffBetween,
			changedSince: git.changedSince,
			commitOf: git.commitOf,
			async read(dir, source, path) {
				const content = await (source === "worktree"
					? files.readText(dir, path)
					: git.read(dir, source, path));
				return content.kind === "text" ? content.text : undefined;
			},
		},
		host: createReviewHost({
			connectors,
			project: (id) => {
				const { project, worktree: found } = projectOf(id);
				return { project, branch: found.branch };
			},
		}),
		agents: {
			start: (id, provider) => agents.start(id, provider),
			setConfig: (chat, configId, value) =>
				agents.setConfig(chat, configId, value),
			yaaServer: (id) => agentContext.yaaServer(id),
			prompt: (chat, text, details) => agents.prompt(chat, text, [], details),
			queued: agents.queued,
			dequeue: agents.dequeue,
			provider: agents.provider,
			name: providerTitle,
		},
		instructions: (id) => settings.get("review.prompt", { worktree: id }),
		skill: hasReviewSkillIn(files),
		// Changes only follow a client's request or an agent's tool call, once
		// `server` exists.
		changed: (id, review) =>
			server.emit("review.changed", { worktree: id, review }),
		failed: (id, what, error) =>
			log.forWorktree(id).warn(`${what} failed`, errorData(error)),
	});
	const workflowHost = createWorkflowHost({ connectors });
	const workflows = createWorkflows({
		store: createWorkflowRunStore(db),
		off: createWorkflowOffStore(db),
		appDir: join(dataDir, "workflows"),
		appFiles: localMachine.files,
		filesAt,
		ports: {
			projects: () => projects.list(),
			createWorktree: (params) => worktrees.create(params),
			worktreeForRef: (params) => worktrees.forRef(params),
			async setupDone(id) {
				const status = steps.setupStatus(id);
				return status === undefined ? undefined : (await status.done).problem;
			},
			async branchName(project, issue) {
				const naming = readBranchNaming(
					connectors.projectConfig(project).config,
				);
				return naming.auto ? generate.worktreeName(project, issue) : undefined;
			},
			agents: {
				start: (id, provider, config) => agents.start(id, provider, config),
				prompt: (chat, text, details) => agents.prompt(chat, text, [], details),
				cancel: (chat) => agents.cancel(chat),
				provider: agents.provider,
				events: (chat) => agents.chat(chat).events,
				async setPermissionMode(id, mode) {
					worktrees.setPermissionMode(id, mode);
					await agents.permissionModeChanged(id);
				},
			},
			reviews: {
				get: (id) => reviews.get(id),
				prepare: (id) => reviews.prepare(id),
				start: (id, options) => reviews.start(id, options),
				fix: (id, ids) => reviews.fix(id, ids),
				rereview: (id) => reviews.rereview(id),
				findings: (id) => annotations.current(id),
			},
			git: {
				changed: async (dir) => (await git.changes(dir)).length,
				async commitAll(dir, message) {
					const unstaged = (await git.changes(dir)).filter(
						(change) => change.unstaged !== null,
					);
					if (unstaged.length > 0) {
						await git.change(
							dir,
							"stage",
							"unstaged",
							unstaged.map(({ path }) => path),
						);
					}
					if ((await git.changes(dir)).length === 0) return undefined;
					await git.commit(dir, message);
					return git.commitOf(dir, "HEAD");
				},
				async push(id) {
					const { project, worktree: found } = projectOf(id);
					await git.perform(
						found.path,
						{ kind: "push", force: false },
						{
							defaultBranch: project.defaultBranch,
							report: (task) => server.emit("git.task", { worktree: id, task }),
						},
					);
					void refreshConnectors(id);
				},
				head: (dir) => git.commitOf(dir, "HEAD"),
			},
			sourceControl: workflowHost,
			knowledge: {
				search: (project, query, limit) =>
					readerKnowledge(knowledge, projectReader(project, "workflow")).search(
						query,
						limit,
					),
				ingest: (project, title, text) =>
					readerKnowledge(knowledge, projectReader(project, "workflow")).ingest(
						title,
						text,
					),
				remember: (project, title, body, author) =>
					readerKnowledge(knowledge, projectReader(project, author)).remember({
						title,
						body,
						forThisProject: true,
					}),
			},
			// Read only once a bot's run gets to its steps, after `bots` exists.
			bots: {
				answer: (message, instructions) => bots.answer(message, instructions),
				repliesAsk: (bot) => bots.repliesAsk(bot),
				reply: (message, text) => bots.reply(message, text),
				name: (bot) => bots.name(bot),
			},
			shell: (dir, command) => {
				const { program, args } = machineAt(dir).commandLine(command, {
					login: true,
				});
				return machineAt(dir).start(program, args, { cwd: dir });
			},
			notify: (run, worktree, title, body) =>
				notifier.message(run, worktree, title, body),
			fetch: (url, init) => fetch(url, init),
			plugins: {
				catalog: () => plugins.workflowCatalog(),
				templates: () => plugins.workflowTemplates(),
				run: (params) => plugins.runWorkflowStep(params),
				cancel: (call) => {
					plugins
						.cancelWorkflowStep(call)
						.catch((error: unknown) =>
							log.warn(
								"a plugin step could not be cancelled",
								errorData(error),
							),
						);
				},
			},
		},
		events: bus,
		usage: (chats, since, until) => usage.chats(chats, since, until),
		record: states.append,
		// Runs change only after core started them or read them, once `server`
		// exists.
		changed: (run) => server.emit("workflows.runChanged", { run }),
		listChanged: () => server.emit("workflows.changed", {}),
		historyDays: () => settings.get("workflows.historyDays"),
		maxTriggeredRuns: () => settings.get("workflows.maxTriggeredRuns"),
		log,
	});
	process.on("exit", workflows.shutdown);
	// Plugin step types and events change what a workflow file may hold.
	plugins.onManifestsChanged(() => server.emit("workflows.changed", {}));
	const triggers = createTriggers({
		workflows,
		store: createWorkflowArmingStore(db),
		bus,
		projects: () => projects.list(),
		assigned: (project) => workflowHost.assigned(project),
		changed: () => server.emit("workflows.triggersChanged", {}),
		log,
	});
	process.on("exit", triggers.stop);
	const bots = createBots({
		store: createBotStore(db),
		projects: () => projects.list(),
		connectors,
		knowledge,
		workflows,
		triggeredInputs,
		publish: (event) => bus.publish(event),
		complete: (choice, prompt) => complete(choice, prompt, []),
		// Sent only once bots changed, after `server` exists.
		onChange: () => server.emit("bots.changed", {}),
		log,
	});
	process.on("exit", bots.stop);
	const worktreeToolsHandle = createWorktreeTools({
		projectOf,
		states: states.states,
		createWorktree: (params) => worktrees.create(params),
		rollbackWorktree: (id, deleteBranch) =>
			deleteBranch ? worktrees.delete(id, true) : worktrees.remove(id, true),
		setupStatus: steps.setupStatus,
		sessionInfo: agents.sessionInfo,
		providers: () =>
			plugins.plugins.flatMap((plugin) => plugin.contributes.providers),
		inspect: (provider) => agentInspector.inspect(provider),
		startChat: (id, provider, config) => agents.start(id, provider, config),
		promptChat: (sessionId, text) => agents.prompt(sessionId, text, []),
		reportStartError: (id, provider, message) => {
			agents.recordStartError(id, provider, message);
		},
		isWorktreeInUse: (id) => projects.worktree(id)?.archived === false,
		log,
	});
	const newIssues = createNewIssueStore(db);
	const issueDrafts = createIssueDrafts({
		events: (id) => agents.chat(id).events,
		add: (id, event) => agents.add(id, event),
		prompt: (id, text) => void agents.prompt(id, text, []),
	});
	const toolServer = createToolServer({
		// On an SSH host the bridge runs with the Node.js there, and reaches
		// this machine's socket through one the connection makes on the host.
		async bridge(worktree, socket) {
			const host = projectOf(worktree).project.ssh?.host;
			if (host === undefined) {
				return { ...nodeLaunch(mcpBridge, [], {}), socket };
			}
			const launch = await programsOn(host).nodeLaunch(mcpBridge, [], {});
			return {
				...launch,
				socket: await machines.ssh(host).forwardSocket(socket),
			};
		},
		tools: createYaaTools([
			pluginTools({
				userDir: userPluginsDir,
				modulesDir: pluginBuild.modulesDir,
				check: (id) => plugins.check(userPluginsDir, id),
				loaded: () => plugins.plugins.map(({ id }) => id),
				logs: () => recentLogs.list().records.map(({ record }) => record),
			}),
			reviewTools(reviews),
			workflowTools(workflows, (id) => projectOf(id).project.id),
			artifactTools(artifacts),
			issueTools({
				drafts: issueDrafts,
				project: (id) => projectOf(id).project.id,
				issuePrompt: (project) => generate.issuePrompt(project),
				tracker: createDraftTrackers({
					connectors,
					connectorTitle: (id) => plugins.connectorDef(id)?.title ?? id,
					remembered: (project) =>
						newIssues.get(project).remembered?.fields ?? {},
				}),
			}),
			worktreeToolsHandle.tools,
			kbTools({
				knowledge,
				locate: (id) => {
					const { project, worktree } = projectOf(id);
					return {
						project: project.id,
						author: `agent in ${project.name}/${worktree.branch}`,
					};
				},
				recall: (id, event) => agents.add(id, event),
			}),
		]),
		log,
	});
	process.on("exit", toolServer.shutdown);
	const allSettingDefinitions = (
		manifests: readonly (typeof plugins.plugins)[number][],
	) => ({
		...Object.fromEntries(
			manifests.flatMap((plugin) =>
				Object.entries(pluginSettingDefinitions(plugin)),
			),
		),
		...coreSettings,
	});
	// After the plugins, whose settings settings.json may hold too.
	const settings = createSettings({
		dir: dataDir,
		definitions: allSettingDefinitions(plugins.plugins),
		projectOf: (id) => projects.locate(id)?.project.id,
		log,
	});
	plugins.onManifestsChanged((manifests) => {
		worktreeToolsHandle.invalidateProviders();
		settings.setDefinitions(allSettingDefinitions(manifests));
	});
	// Choices projects made before they had settings of their own move to
	// their settings files, once.
	for (const { id } of projects.list()) {
		const stored = projectConnectors.get(id);
		const moved = projectConfigSettings(stored.config);
		const keys = Object.entries(moved.settings);
		if (keys.length === 0) continue;
		for (const [key, value] of keys) {
			try {
				settings.set({ key, value, layer: { kind: "project", id } });
			} catch (error) {
				log.warn("a project's choice did not move to its settings", {
					project: id,
					key,
					...errorData(error),
				});
			}
		}
		connectors.setProjectConfig(id, { ...stored, config: moved.rest });
	}
	const agentContext = createAgentContext({
		store: createContextStore(db),
		worktree: (id) => {
			const { project, worktree: found } = projectOf(id);
			return {
				path: found.path,
				project: project.id,
				repository: project.path,
			};
		},
		yaaTools: {
			layers: (id) => {
				const state = settings.current();
				const project = projectOf(id).project.id;
				const at = (values: Readonly<Record<string, unknown>> | undefined) => {
					const value = values?.[YAA_TOOLS];
					return typeof value === "boolean" ? value : undefined;
				};
				return {
					app: state.set.includes(YAA_TOOLS) ? at(state.values) : undefined,
					project: at(state.projects[project]?.values),
					worktree: at(state.worktrees[id]?.values),
				};
			},
			set: (id, layer, enabled) =>
				settings.set({
					key: YAA_TOOLS,
					value: enabled,
					...(layer === "app"
						? {}
						: {
								layer:
									layer === "project"
										? { kind: "project", id: projectOf(id).project.id }
										: { kind: "worktree", id },
							}),
				}),
			onChange: (listener) => settings.onChange(listener),
		},
		providers: () =>
			plugins.plugins.flatMap((plugin) => plugin.contributes.providers),
		discover: (provider, folders) =>
			plugins.discover(provider, folders, machines.hostAt(folders.cwd)),
	});
	const updates = createUpdates({
		automatic: () => settings.get("updates.automatic"),
		check: checkForUpdate,
		install: installUpdate,
	});
	const search = createTextSearch({
		machineAt,
		// The bundled ripgrep is this machine's; a host brings its own.
		rgPath: (folder) =>
			machines.hostAt(folder) === undefined ? ripgrepPath : "rg",
		log,
	});
	const notifier = createNotifier({
		projects: () => projects.list(),
		states: states.states,
		details: states.details,
		on: () => settings.get("notifications.enabled"),
		enabled: (event, id) =>
			settings.get(
				`notifications.${event}`,
				id === undefined ? {} : { worktree: id },
			),
		sound: (event, id) => ({
			sound: settings.get(
				`notifications.${event}Sound`,
				id === undefined ? {} : { worktree: id },
			),
			volume: settings.get("notifications.volume"),
		}),
		show: (notification) =>
			notify(notification, settings.get("notifications.flash")),
		// Notifications show only after a state changes, and the snooze only
		// changes at a client's request, once `server` exists.
		shown: (sound) => server.emit("notifications.shown", sound),
		badge,
		changed: (state) => server.emit("notifications.changed", state),
	});
	states.onChange(notifier.update);
	settings.onChange(notifier.update);
	let told: string | undefined;
	const tellBackground = () => {
		const { values } = settings.current();
		const keepRunning = coreSettings["service.keepRunning"].parse(
			values["service.keepRunning"],
		);
		const startAtLogin = coreSettings["service.startAtLogin"].parse(
			values["service.startAtLogin"],
		);
		const state = `${keepRunning} ${startAtLogin}`;
		if (state === told) return;
		told = state;
		background(keepRunning, startAtLogin);
	};
	tellBackground();
	settings.onChange(tellBackground);
	projects.onChange(notifier.update);
	worktrees.onChange(notifier.update);
	const kbCli = createKbCommand({ dataDir, ...kbCommand });
	kbCli
		.refresh()
		.catch((error: unknown) =>
			log.warn("updating the yaa-kb command failed", errorData(error)),
		);
	const kbRequests = createKbRequests(
		knowledge,
		pick,
		kbSources,
		() => [
			...projects.list().map((project) => ({
				principal: projectPrincipal(project.id),
				kind: "project" as const,
				name: project.name,
			})),
			...bots.readers(),
			{
				principal: KB_CLIENT_PRINCIPAL,
				kind: "client" as const,
				name: "yaa-kb",
			},
		],
		reveal,
	);
	let sandboxed: boolean | undefined;
	const server = createCoreServer({
		doctor: createDoctor({
			machine: localMachine,
			manifests: () => plugins.plugins,
			checkProvider: (provider) => providerStatuses.check(provider, undefined),
			inspectConnector: (connector) => connectors.inspect(connector),
			sandboxed: () => sandboxed,
		}),
		doctorStore: createDoctorStore(db),
		modelServers,
		themes: createThemes({
			appDir: join(dataDir, "themes"),
			appFiles: localMachine.files,
			projects: () => projects.list(),
			filesAt,
			plugins,
			log,
		}),
		kbRequests,
		notifier,
		artifacts,
		updates,
		connectors,
		providerStatuses,
		agentInspector,
		annotations,
		reviews,
		workflows,
		triggers,
		bots,
		generate,
		newIssues,
		issueDrafts,
		agentContext,
		log,
		rendererLog: createLogger(write, "renderer"),
		recentLogs,
		settings,
		keybindings,
		views: createViewStore(db),
		overview: createOverviewStore(db),
		pluginProjectStore: createPluginProjectStore(db),
		usage,
		prices,
		quotas,
		place: createPlaceStore(db),
		menu: createMenuStore(db),
		scenes: createSceneStore(db),
		pluginAppStore,
		plugins,
		agents,
		pick,
		copy,
		quit,
		service: {
			state: async () => ({
				pid: process.pid,
				kbCommand: await kbCli.state(),
			}),
			installKbCommand: () => kbCli.install(),
		},
		projects,
		worktrees,
		states,
		terminals,
		watches,
		search,
		worktreeRequests: createWorktreeRequests({
			worktree,
			files,
			watches,
			reveal,
			copiedFiles,
			remote: (root) => machines.hostAt(root) !== undefined,
			search,
			store: createPluginStore(db),
		}),
		gitRequests: createGitRequests({
			worktree,
			defaultBranch: (id) => projectOf(id).project.defaultBranch,
			busy: agents.busy,
			git,
			generate,
			// Sent only for a client's request, once `server` exists.
			task: (worktree, task) => server.emit("git.task", { worktree, task }),
			pushed: (worktree) => void refreshConnectors(worktree),
		}),
	});
	workflows.recover();
	triggers.start();
	// The agents on this machine are known before a chat asks.
	providerStatuses.refresh(undefined);
	log.info("core started", { pid: process.pid, dataDir });

	// yaa-kb's own requests: the user's, as the Knowledge section makes them.
	const kbCliServer = createServer(kbUserProtocol, kbRequests, {
		onError: (error) => log.debug("a yaa-kb request failed", errorData(error)),
	});

	return {
		connect: server.connect,
		connectKb: kbCliServer.connect,
		kbMcp: () => kbClientServer(knowledge),
		attachChild: (child, port, id) => {
			switch (child) {
				case "plugin-host":
					plugins.attachHost(port, id);
					return;
				case "kb":
					knowledge.attach(port, id);
					return;
			}
		},
		reportUpdate: updates.report,
		log: write,
		windowFocus: notifier.focus,
		appSandbox: (value) => {
			sandboxed = value;
		},
		openLink: (link) => server.emit("links.opened", { link }),
	};
};
