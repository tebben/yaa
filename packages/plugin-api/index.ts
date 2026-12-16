// The API a plugin's backend module gets (docs/spec/03-plugins.md). It is
// unstable, 0.x, until 1.0.0
// (docs/decisions/0114-plugin-api-unstable-until-1-0.md): when a plugin
// needs something it lacks, change it here, in contracts and in core.
import {
	type ConnectorAuthStatus,
	ConnectorError,
	type ConnectorErrorKind,
	type ConnectorHost,
	type ConnectorReport,
	hostsAuthStatus,
	type KeyringStatus,
} from "@yaa/contracts/connectors";
import type {
	DocumentContent,
	ExtractedFileInput,
	Fact,
	FactInput,
	KbPluginEvent,
	KbRights,
	PluginSpace,
	SearchQuery,
	SearchResult,
	SourcePageInput,
} from "@yaa/contracts/kb";
import type { YaaLink } from "@yaa/contracts/links";
import type { Logger } from "@yaa/contracts/log";
import type {
	Disposable,
	EventName,
	ParamsIn,
	PayloadIn,
	ProtocolDefinition,
	RequestName,
	ResultOut,
} from "@yaa/contracts/protocol";
import type {
	AgentSpawn,
	AuthStatus,
	Detection,
	DiscoveredItem,
	Discovery,
	Quota,
	QuotaWindow,
	RequestUsage,
	SwitchedOff,
} from "@yaa/contracts/providers";
import type { Handlers } from "@yaa/contracts/server";
import type { DirEntry } from "@yaa/contracts/worktree-files";

export type {
	AgentSpawn,
	AuthStatus,
	ConnectorAuthStatus,
	ConnectorErrorKind,
	ConnectorHost,
	ConnectorReport,
	Detection,
	DirEntry,
	DiscoveredItem,
	Discovery,
	Disposable,
	DocumentContent,
	ExtractedFileInput,
	Fact,
	FactInput,
	KbPluginEvent,
	KbRights,
	KeyringStatus,
	PluginSpace,
	Quota,
	QuotaWindow,
	RequestUsage,
	SearchQuery,
	SearchResult,
	SourcePageInput,
	SwitchedOff,
	YaaLink,
};
export { ConnectorError, hostsAuthStatus };

export type CommandHandler = () => void | Promise<void>;

// What `serve` returns: the way to send the plugin's UI an event its
// protocol declares. Disposing stops serving.
export type PluginServer<P extends ProtocolDefinition> = Disposable & {
	emit<E extends EventName<P>>(event: E, payload: PayloadIn<P, E>): void;
};

// A connection to one agent (docs/spec/05-agents-chat.md). It says how to
// find, sign in to and start the agent; core runs the process and speaks ACP
// to it.
// The machine a provider's agent runs on: this one, or the SSH host of the
// project the session is in (docs/spec/02-worktrees.md, SSH projects). The
// agent's program, its sign-in and its configuration are all there, so a
// provider reaches them through this and never through the plugin context's
// own `programs` and `userFiles`, which are this machine's.
export type ProviderMachine = {
	readonly programs: Programs;
	readonly userFiles: PluginContext["userFiles"];
};

export type AgentProvider = {
	// Finds the installed agent and its version.
	detect(on: { machine: ProviderMachine }): Promise<Detection>;
	// Asked only of an agent `detect` found.
	authStatus(on: { machine: ProviderMachine }): Promise<AuthStatus>;
	// How to start the agent for a session in the folder. `off` names what
	// yaa switches off, which a provider with `mcp-toggling` or
	// `skill-toggling` has the agent leave out (docs/spec/09-mcp-skills.md).
	spawn(session: {
		cwd: string;
		off: SwitchedOff;
		machine: ProviderMachine;
	}): Promise<AgentSpawn>;
	// For a provider with `discovery`: the MCP servers and skills the agent's
	// configuration names for a session in the folder. `repository` is the main
	// checkout of the repository the folder is a worktree of.
	discover?(session: {
		cwd: string;
		repository: string;
		machine: ProviderMachine;
	}): Promise<Discovery>;
	// For a provider with `usage-log`: what the requests of the agent's session
	// `session` (the id ACP gave it) that ended after `after` and up to `until`
	// used, oldest first, read from the agent's own record
	// (docs/decisions/0107-provider-reads-its-own-usage.md). Times are epoch
	// milliseconds. Requests are reported as the agent counts them; core maps
	// them with the provider's `tokenReport`.
	usageLog?(request: {
		session: string;
		after: number;
		until: number;
		machine: ProviderMachine;
	}): Promise<RequestUsage[]>;
	// For a provider with `quota`: how much of the limits of the agent's
	// subscription is used, read anew; null when the agent is not installed or
	// not on a subscription, such as with an API key. It throws when it cannot
	// tell (docs/spec/08-usage-cost.md).
	quota?(on: { machine: ProviderMachine }): Promise<Quota | null>;
};

// A signed-in access provider for a source-control host or issue tracker
// (docs/spec/04-connectors.md).
export type Connector<P extends ProtocolDefinition = ProtocolDefinition> = {
	detect(): Promise<Detection>;
	// Asked only when `detect` reported `installed: true`.
	authStatus(): Promise<ConnectorAuthStatus>;
	// Form or dev sign-in, when manifest `auth.kind` is not `"terminal"`.
	signIn?(
		values: Readonly<Record<string, string>>,
	): Promise<ConnectorAuthStatus>;
	// Non-terminal sign-out.
	signOut?(): Promise<ConnectorAuthStatus>;
	protocol: P;
	handlers: Handlers<P>;
};

// Reads a file of a format the knowledge base does not, by an extension the
// manifest's `kbExtractors` entry lists.
export type KnowledgeExtractor = {
	extract(file: {
		name: string;
		bytes: Uint8Array;
	}): Promise<ExtractedFileInput>;
};

// Reads a scanned page, a PNG, and returns its text as Markdown.
export type KnowledgeOcrEngine = {
	read(png: Uint8Array): Promise<string>;
};

// Gives a space items to ingest. `cursor` is what the last page returned,
// null the first time; a sync asks again while `more` is true. An item
// whose content did not change since the last sync costs nothing.
export type KnowledgeSource = {
	fetch(cursor: string | null): Promise<SourcePageInput>;
};

// What the user answered so far when a plugin asked for spaces.
export type KnowledgeAccess = {
	granted: string[];
	waiting: string[];
	refused: string[];
};

// The knowledge base within the plugin's grant
// (docs/spec/16-knowledge-base.md, Agents and plugins): the spaces its
// manifest's `kbSpaces` declares, which it may write, and those the user
// let it use. Calls outside the grant reject.
export type PluginKnowledgeBase = {
	spaces(): Promise<PluginSpace[]>;
	// Searches the spaces it may read, or those of them `query.spaces` names.
	search(query: SearchQuery): Promise<SearchResult>;
	get(document: number): Promise<DocumentContent>;
	// Markdown text, or a file read by its extension; the document's id.
	ingest(
		space: string,
		item:
			| { type: "markdown"; title: string; text: string }
			| { type: "file"; name: string; bytes: Uint8Array },
	): Promise<number>;
	// An active fact in a space it may write.
	remember(fact: FactInput): Promise<Fact>;
	forget(what: { type: "document" | "fact"; id: number }): Promise<void>;
	// Asks the user, once, to let it use spaces it does not own. Those it
	// was granted come back at once; the user's answer to the rest comes as
	// a `kb.access` event.
	requestAccess(request: {
		spaces: string[];
		rights: KbRights;
		reason: string;
	}): Promise<KnowledgeAccess>;
	// Hears what happens in the spaces it may read.
	watch(listener: (event: KbPluginEvent) => void): Disposable;
	// Registers what the manifest contributes: `kbExtractors`,
	// `kbOcrEngines` and `kbSources`.
	registerExtractor(id: string, extractor: KnowledgeExtractor): Disposable;
	registerOcrEngine(id: string, engine: KnowledgeOcrEngine): Disposable;
	registerSource(id: string, source: KnowledgeSource): Disposable;
};

// A run of a step of a type the manifest's `workflowSteps` contributes
// (docs/spec/10-workflows.md, Plugins): its settings, the text ones
// rendered, and where it runs. A step with a worktree works in it.
export type WorkflowStepCall = {
	settings: Record<string, unknown>;
	run: { id: string; workflow: string; step: string };
	project: { id: string; path: string };
	worktree: { id: string; path: string; branch: string } | null;
	// Aborts when the run is cancelled or paused.
	signal: AbortSignal;
	// A line for the step's log on the run page.
	log(text: string): void;
};

// Runs the step: what it hands to later steps, checked against the
// `outputs` the manifest declares. A throw fails the step.
export type WorkflowStepRunner = {
	run(call: WorkflowStepCall): Promise<Record<string, unknown>>;
};

export type PluginWorkflows = {
	// Registers a step type the manifest contributes in `workflowSteps`.
	registerStep(id: string, runner: WorkflowStepRunner): Disposable;
	// Publishes an event the manifest declares in `workflowEvents` on the
	// app's event bus, for triggers and wait steps; without a project it
	// reaches every project.
	publish(
		name: string,
		event: { project?: string; data?: Record<string, unknown> },
	): Promise<void>;
};

// An OS notification from the plugin. It shows, with the From plugins
// sound, only while yaa's window is not in front and notifications are on and
// not snoozed. A click brings yaa to the front and opens `link`: a worktree,
// a project's overview, or one of a plugin's sections, which gets the link's
// path (`SectionContext.links`). One per `key` shows at a time.
export type PluginNotification = {
	title: string;
	body: string;
	link?: YaaLink;
	key?: string;
};

export type ProgramOptions = {
	cwd?: string | undefined;
	env?: Readonly<Record<string, string>> | undefined;
	input?: string | undefined;
	timeoutMs?: number | undefined;
};

// How a program that ran to its end ended.
export type ProgramResult = { code: number; stdout: string; stderr: string };

// A file a program wrote.
export type ProgramFile = { name: string; bytes: Uint8Array };

// The programs of a machine.
export type Programs = {
	// The path of a program on the PATH, or undefined when there is none.
	find(name: string): Promise<string | undefined>;
	// Runs a program to its end, whatever its exit code.
	// One that cannot start or takes more than `timeoutMs` (default 10s) throws.
	run(
		path: string,
		args: string[],
		options?: ProgramOptions,
	): Promise<ProgramResult>;
	// Whether a CLI is installed, by finding `name` and running it with
	// `--version`: its version as `parseVersion` reads it from the output, or
	// what is wrong, `missing` when it is not on the PATH.
	detect(name: string, options: DetectOptions): Promise<Detection>;
};

export type DetectOptions = {
	// The version in what `--version` printed, or undefined when there is none.
	parseVersion(stdout: string): string | undefined;
	// What the user is told when the program is not on the PATH.
	missing: string;
	env?: Readonly<Record<string, string>> | undefined;
};

export type PluginContext = {
	// The plugin's id from its manifest.
	readonly id: string;
	readonly commands: {
		// Runs `handler` for a command the manifest contributes to the backend.
		// A command without a handler fails when it runs.
		register(command: string, handler: CommandHandler): Disposable;
	};
	readonly providers: {
		// Connects an agent for a provider the manifest contributes.
		register(provider: string, agent: AgentProvider): Disposable;
	};
	readonly connectors: {
		// Registers a connector contributed in the manifest.
		register<P extends ProtocolDefinition>(
			connector: string,
			implementation: Connector<P>,
		): Disposable;
		// Calls another plugin's connector service through core.
		call<P extends ProtocolDefinition, M extends RequestName<P>>(
			connector: string,
			protocol: P,
			method: M,
			params: ParamsIn<P, M>,
		): Promise<ResultOut<P, M>>;
	};
	// Encrypted secrets in the OS keyring, scoped to this plugin.
	readonly secrets: {
		status(): Promise<KeyringStatus>;
		get(key: string): Promise<string | undefined>;
		set(key: string, value: string): Promise<void>;
		delete(key: string): Promise<void>;
	};
	readonly kb: PluginKnowledgeBase;
	readonly workflows: PluginWorkflows;
	readonly notifications: {
		post(notification: PluginNotification): Promise<void>;
	};
	// App-wide JSON storage persisted in SQLite, scoped to this plugin.
	readonly storage: {
		get(key: string): Promise<unknown>;
		set(key: string, value: unknown): Promise<void>;
	};
	// The programs installed on this machine, such as a connector's CLI.
	readonly programs: Programs & {
		// Runs a program that writes files, such as a CLI's download, into a
		// new empty folder, passed to it where `{folder}` stands in `args`:
		// how it ended and the files it wrote there, at the folder's top.
		// The folder is removed after.
		runForFiles(
			path: string,
			args: string[],
			options?: ProgramOptions,
		): Promise<ProgramResult & { files: ProgramFile[] }>;
	};
	// Files of this machine outside the worktrees, read only, such as a
	// tool's own configuration. Paths are absolute; a leading ~ is the home folder.
	readonly userFiles: {
		// The file's text, or undefined when there is no such file.
		read(path: string): Promise<string | undefined>;
		// The folder's entries, none when there is no such folder.
		readDir(path: string): Promise<DirEntry[]>;
		// The rows `sql` selects from an SQLite file, opened read only, with a
		// blob as a `Uint8Array`; undefined when there is no such file.
		query(
			path: string,
			sql: string,
		): Promise<Record<string, unknown>[] | undefined>;
	};
	// Answers the requests of the plugin's own UI, in a protocol the plugin
	// defines with `defineProtocol`. One per plugin.
	serve<P extends ProtocolDefinition>(
		protocol: P,
		handlers: Handlers<P>,
	): PluginServer<P>;
	// Lines go to the app's log file, tagged with the plugin's id.
	readonly log: Logger;
};

// What a backend module exports. The host calls `activate` once, on the
// plugin's first activation event.
export type PluginBackend = {
	activate(context: PluginContext): void | Promise<void>;
};
