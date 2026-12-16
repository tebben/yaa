// What a plugin's UI module exports (docs/spec/03-plugins.md). Components
// run on the app's Svelte runtime and use @yaa/ui; build them with the yaa
// plugin build (docs/decisions/0015-plugin-ui-loading.md).
import type {
	ContextKind,
	ContextLayer,
	LayeredToggles,
	ProviderDiscovery,
} from "@yaa/contracts/agent-context";
import type {
	AgentEvent,
	IssueDraft,
	PromptAttachment,
	QuestionAnswer,
	QueuedPrompt,
} from "@yaa/contracts/agent-events";
import type {
	Annotation,
	AnnotationChange,
	AnnotationDraft,
	AnnotationSource,
} from "@yaa/contracts/annotations";
import type { Client } from "@yaa/contracts/client";
import type {
	CachePriority,
	ConnectorErrorKind,
	ConnectorReport,
	ProjectConnectorConfig,
} from "@yaa/contracts/connectors";
import type {
	CommitDetails,
	CommitFile,
	GitLog,
	GitRun,
	GitRunResult,
	GitStash,
	GitTask,
	LogScope,
	RepoState,
} from "@yaa/contracts/git";
import type {
	IssueDetail,
	IssueRef,
	IssueSummary,
	IssueTrackerMatch,
} from "@yaa/contracts/issue-tracker";
import type { KbUserProtocol } from "@yaa/contracts/kb-protocol";
import type { LogRecord } from "@yaa/contracts/log";
import type {
	PluginConnector,
	PluginProvider,
} from "@yaa/contracts/plugin-manifest";
import type { Project, Worktree } from "@yaa/contracts/projects";
import type {
	Disposable,
	ParamsIn,
	ProtocolDefinition,
	RequestName,
	ResultOut,
} from "@yaa/contracts/protocol";
import type {
	AgentReport,
	ProviderStatus,
	ProviderStatuses,
} from "@yaa/contracts/providers";
import type {
	PublishPlan,
	PublishVerdict,
	ReviewReference,
	ReviewStart,
	ReviewView,
} from "@yaa/contracts/review";
import type { ModelChoice } from "@yaa/contracts/settings";
import type {
	ChangeRequest,
	SourceControlMatch,
} from "@yaa/contracts/source-control";
import type { Terminal, TerminalSize } from "@yaa/contracts/terminals";
import type {
	TextMatch,
	TextQuery,
	TextSearchResult,
} from "@yaa/contracts/text-search";
import type {
	ProjectWorktreeUsage,
	UsageGroup,
	WorktreeQuota,
} from "@yaa/contracts/usage-protocol";
import type { WorkflowUserProtocol } from "@yaa/contracts/workflow-run";
import type {
	BranchChanges,
	DirEntry,
	EditorTarget,
	FileBytes,
	FileContent,
	FileWrite,
	GitAction,
	GitChange,
	GitFiles,
	GitRevision,
	GitSection,
	IgnoredFiles,
	LastChange,
	RemoteImage,
} from "@yaa/contracts/worktree-files";
import type { WorktreeState } from "@yaa/contracts/worktree-state";
import type { Component } from "svelte";
import type { Attachment } from "svelte/attachments";

// The plugin's backend, as one of its panels calls it.
export type PluginBackendClient<P extends ProtocolDefinition> = Pick<
	Client<P>,
	"request" | "subscribe"
> & {
	// The backend started over, so it has forgotten what it held.
	onRestart(listener: () => void): Disposable;
};

// A widget that takes the keyboard for itself.
export type CapturingWidget = "terminal" | "editor" | "game";

// A box on screen, in the window's CSS pixels.
export type JumpRect = {
	left: number;
	top: number;
	width: number;
	height: number;
};

// The text on screen of a widget that draws it itself, such as a terminal,
// or keeps a cursor in it, such as a code editor, for flash jump to search
// in place of the widget's elements (docs/spec/01-ui-layout-theming.md).
export type JumpText = {
	// The lines on screen, top first.
	readonly lines: readonly string[];
	// Where characters `start` to `end` of a line are, undefined when out of
	// sight.
	rect(line: number, start: number, end: number): JumpRect | undefined;
	// Puts the cursor, or a selection, on characters `start` to `end` of a line
	// and focuses the widget.
	jump(line: number, start: number, end: number): void;
	// Where the cursor is, for a jump to glide from.
	cursor?(): JumpRect | undefined;
};

// Git as it sees the view's worktree.
export type ViewGit = {
	files(): Promise<GitFiles>;
	// The ignored files and folders; a folder ends with `/` and stands for
	// everything in it.
	ignored(): Promise<string[]>;
	// Every ignored file, those near the top first; `truncated` when there are
	// more than were returned.
	ignoredFiles(): Promise<IgnoredFiles>;
	changes(): Promise<GitChange[]>;
	// The latest commit that changed the file.
	lastChange(path: string): Promise<LastChange>;
	read(source: GitRevision, path: string): Promise<FileContent>;
	// Where the checkout stands against its upstream and the default branch,
	// and what git or core is in the middle of in it. `files.watch` says when
	// to read it again.
	state(): Promise<RepoState>;
	// Fetches, pushes, pulls, merges, rebases, settles conflicts and handles
	// stashes. Resolves once git is done, which for a push can take minutes.
	// Rejects with what git said; stopping on conflicts is not a failure.
	// What rewrites files is refused while an agent is in a turn.
	run(action: GitRun): Promise<GitRunResult>;
	// Ends the running fetch, push or pull.
	cancel(): Promise<void>;
	// Calls `listener` as a fetch, push or pull starts, prints and ends, null
	// once it has ended. `state` has the one already running.
	watchTask(listener: (task: GitTask | null) => void): Disposable;
	branches(): Promise<{ local: string[]; remote: string[] }>;
	// The repository's stashes, which its worktrees share, latest first.
	stashes(): Promise<GitStash[]>;
	// The files a stash changes, untracked ones included.
	stashFiles(stash: string): Promise<CommitFile[]>;
	// The latest `limit` commits, children before parents: of every branch,
	// or of the checked out one, its upstream and the default branch.
	log(scope: LogScope, limit: number): Promise<GitLog>;
	details(commit: string): Promise<CommitDetails>;
	change(
		action: GitAction,
		section: GitSection,
		paths: readonly string[],
	): Promise<void>;
	commit(message: string): Promise<void>;
	// A commit message from the staged changes, or from all of them when
	// nothing is staged, by the model the user picked in settings; takes
	// seconds. `hint` is what is typed already. Rejects with what is wrong,
	// such as that no model is picked.
	generateMessage(hint: string): Promise<string>;
	// What the branch changed since it left `target`, or the project's default
	// branch, uncommitted changes included: the base and the files.
	branchChanges(target?: string): Promise<BranchChanges>;
	// The subjects of the branch's commits that `target` lacks, oldest first.
	branchSubjects(target: string): Promise<string[]>;
	// A change request's title and description from the branch's commits and
	// its diff against `target`, by the model the user picked in settings;
	// takes seconds. `hint` is what is typed already, followed as
	// instructions or built on as a draft. Rejects with what is wrong, such as
	// that no model is picked.
	generateRequest(
		target: string,
		hint: string,
	): Promise<{ title: string; description: string }>;
};

// A watch on the worktree's files.
export type FileWatch = Disposable & {
	// Resolves once changes are seen, and rejects with why they are not. After
	// a rejection the next call tries again.
	started(): Promise<void>;
};

// The folder of the view's worktree. Paths are relative to it, with `/`; one
// that leaves the folder or touches `.git` is refused.
export type ViewFiles = {
	// The folder's entries; "" is the worktree's folder itself.
	readDir(path: string): Promise<DirEntry[]>;
	// A file's text; one that is not there, not UTF-8 text or too large to
	// open says so.
	read(path: string): Promise<FileContent>;
	// A file's bytes, base64 encoded; missing and oversized files say so.
	readBytes(path: string): Promise<FileBytes>;
	// Fetches an HTTPS image after the user has agreed to load it.
	fetchImage(url: string): Promise<RemoteImage>;
	// Writes the text over the file at `version`, as `read` gave it, or makes
	// the file when `version` is null. A file at another version is left alone
	// and reported.
	write(path: string, text: string, version: string | null): Promise<FileWrite>;
	// A new empty file, or a new folder when the path ends with `/`, with the
	// folders its path needs.
	create(path: string): Promise<void>;
	// Moves a file or folder; never over something that exists.
	rename(from: string, to: string): Promise<void>;
	// Removes a file, or a folder with everything in it.
	remove(path: string): Promise<void>;
	// Copies the files and folders another app put on the system's clipboard
	// into the folder at `path`, each with ` copy` added to a name taken
	// there. Resolves with the paths they got; refused on an SSH host and
	// when no files are copied.
	paste(path: string): Promise<string[]>;
	// Shows a file or folder in the system's file manager; the empty path
	// opens the checkout's folder.
	reveal(path: string): Promise<void>;
	// Calls `listener` after files change in the worktree, ignored folders
	// aside, or after git's view of it does, as on staging; also after core
	// started again, which may have missed changes. While the view's worktree
	// is not on screen, changes are held and `listener` is called once it is.
	watch(listener: () => void): FileWatch;
};

export type ViewSearch = {
	// The lines of the worktree's files that match, as they are on disk. The
	// plugin has one search running per worktree: a newer one ends it, and it
	// answers `superseded`. One that takes more than 10 seconds fails.
	// `onMatches` gets the matches in batches while the search runs, in the
	// order they are found; the answer holds all of them, sorted.
	text(
		query: TextQuery,
		onMatches: (matches: TextMatch[]) => void,
	): Promise<TextSearchResult>;
};

// JSON values the plugin keeps for the view's worktree, across restarts,
// until the worktree is finished. State that must survive a reload goes here.
export type ViewStorage = {
	// Undefined when nothing is kept under the key. Check what comes back: an
	// earlier version of the plugin may have stored it.
	get(key: string): Promise<unknown>;
	// Undefined removes the key.
	set(key: string, value: unknown): Promise<void>;
};

// A view's list or tree, which the app's list keys move through: J and K,
// H and L, gg and G, Ctrl D and Ctrl U, the arrows, and Ctrl N and P while
// typing. Returning false (or omitting an operation) hands the move to the
// app's generic container navigator.
export type ListNavigation = {
	next(): boolean | void;
	previous(): boolean | void;
	first?(): boolean | void;
	last?(): boolean | void;
	halfPage?(direction: 1 | -1): boolean | void;
	left?(): boolean | void;
	right?(): boolean | void;
	// Whether the keys are the list's now; they are when this is left out.
	enabled?(): boolean;
};

// A file to show in the worktree's editor.
export type OpenDocument = {
	target: EditorTarget;
	// Where to go in it: the line and column, both from 1 and the column in
	// UTF-16 units, and how much to select from there. Without a column the
	// cursor goes to the line's start, and without a length nothing is
	// selected. In a diff the line is on the new side, unless `side` says old.
	at?:
		| {
				side?: "old" | "new" | undefined;
				line: number;
				column?: number | undefined;
				length?: number | undefined;
		  }
		| undefined;
	// Keeps its tab open; otherwise the next file opened may reuse it.
	keep?: boolean | undefined;
	// False leaves focus where it is, as a click in a list of files does.
	focus?: boolean | undefined;
};

export type PickItem = {
	id: string;
	label: string;
	detail?: string;
	// Paths and branch names are set in the mono font.
	mono?: boolean;
};

// A list to pick one item from, shown in the app's palette.
export type PickSource = {
	// Names the dialog for screen readers.
	label: string;
	placeholder: string;
	// The items matching what was typed, best first.
	items(query: string): readonly PickItem[];
	// Shown when `items` is empty.
	empty(query: string): string;
	accept(item: PickItem): void;
	// The palette closed, picked or not; runs before `accept`. A view that
	// is a dialog hides while it picks, and shows again here.
	closed?(): void;
};

// Events of one of the worktree's agent sessions that are new to the panel.
export type SessionNews = {
	sessionId: string;
	// The id of the provider whose agent runs it.
	provider: string;
	events: readonly AgentEvent[];
};

// The agent sessions of the panel's worktree, which core holds
// (docs/spec/05-agents-chat.md). The calls reject with core's reason.
export type PanelAgents = {
	// The providers the loaded plugins contribute, with each icon resolved to
	// its plugin asset URL.
	providers(): Promise<readonly PluginProvider[]>;
	// Whether a chat can start with the provider on the machine the worktree
	// is on, as core last checked; core checks a machine's agents when it
	// starts using it, and again after a sign-in, a failed start or a plugin
	// reload.
	status(provider: string): Promise<ProviderStatus>;
	// Checks the provider anew; `watchStatuses` listeners hear of it too.
	check(provider: string): Promise<ProviderStatus>;
	// Calls the listener with what core knows of every provider on the
	// worktree's machine, without waiting for a check, and after each change.
	// `failed` is called when it cannot be read.
	watchStatuses(
		listener: (statuses: ProviderStatuses) => void,
		failed: (reason: unknown) => void,
	): Disposable;
	// Opens a probe session to check connection and list the provider's models.
	inspect(provider: string): Promise<AgentReport>;
	// Calls the listener first with every session, oldest first, and the
	// events each has so far, an empty list when there is none, and then with
	// each event as it arrives; none twice and none left out. `failed` is
	// called when the sessions cannot be read.
	subscribe(
		listener: (news: readonly SessionNews[]) => void,
		failed: (reason: unknown) => void,
	): Disposable;
	// Calls the listener with the worktree's active chat, undefined while it
	// has none, as it is and after each change. A new chat becomes active.
	// `failed` is called when it cannot be read.
	watchActive(
		listener: (sessionId: string | undefined) => void,
		failed: (reason: unknown) => void,
	): Disposable;
	// Makes the chat the active one, which other views send to.
	activate(sessionId: string): Promise<void>;
	// Says the panel shows the chat to the user, who has the window in front,
	// or that it no longer does. A chat shown has no unread reply: one that is
	// there is read, and a turn that ends leaves none.
	view(sessionId: string, viewing: boolean): Promise<void>;
	// Runs the provider's login command in a new terminal of the worktree; the
	// terminal's id, for `terminals.show`.
	signIn(provider: string): Promise<string>;
	// Starts the provider's agent in the worktree; the new session's id.
	start(provider: string): Promise<string>;
	// Accepts a message into core's queue. Dispatch failures arrive as
	// queue.error events and leave the message waiting.
	prompt(
		sessionId: string,
		text: string,
		attachments: readonly PromptAttachment[],
	): Promise<void>;
	// Sends a message into the turn that is running, for an agent that takes
	// one (`capabilities.steering` of its events); rejects for one that does
	// not.
	steer(
		sessionId: string,
		text: string,
		attachments: readonly PromptAttachment[],
	): Promise<void>;
	// Removes a waiting message and returns it so the UI can recall its draft.
	dequeue(sessionId: string, id: string): Promise<QueuedPrompt>;
	// Steers an existing waiting message without resubmitting it.
	steerQueued(sessionId: string, id: string): Promise<void>;
	cancel(sessionId: string): Promise<void>;
	// Ends the chat's agent and starts it again on the same session, so it
	// picks up what changed. Refused while a turn runs.
	restart(sessionId: string): Promise<void>;
	setConfig(sessionId: string, configId: string, value: string): Promise<void>;
	answerPermission(
		sessionId: string,
		requestId: string,
		optionId: string,
	): Promise<void>;
	answerQuestion(
		sessionId: string,
		requestId: string,
		answer: QuestionAnswer,
	): Promise<void>;
	// Publishes a file the chat's agent wrote outside the worktree as an
	// artifact of the chat; rejects for a path it did not write.
	keepArtifact(sessionId: string, path: string): Promise<void>;
	// How much of their subscriptions the agents on the worktree's machine
	// have used.
	readonly quota: SubscriptionLimits;
};

// What a panel shows a terminal on.
export type TerminalScreen = {
	size(): TerminalSize;
	// Starts over with what is on the terminal, as escape sequences.
	reset(data: string): void;
	// Shows the output that follows; `shown` is called once the screen has
	// taken it in, which is what keeps a fast program in step.
	write(data: string, shown: () => void): void;
	// The terminal could not be shown.
	fail(problem: string): void;
};

// A screen's connection to its terminal. It attaches again by itself after
// the app's core restarted.
export type TerminalLink = {
	// Input for the program in the terminal.
	write(data: string): void;
	resize(size: TerminalSize): void;
	// Leaves the terminal running.
	dispose(): void;
};

// The panel's worktree's terminals, which the app's core runs, so they go on
// while no panel shows them.
export type PanelTerminals = {
	// Calls `listener` with them, oldest first, as they are and after each
	// change.
	watch(listener: (terminals: readonly Terminal[]) => void): Disposable;
	// A new one in the worktree's folder, by its id. Its shell starts when a
	// screen first connects.
	create(): Promise<string>;
	// Ends its program.
	close(id: string): Promise<void>;
	connect(id: string, screen: TerminalScreen): TerminalLink;
	// Opens the panel that shows terminals, with this one on screen and
	// focused.
	show(id: string): void;
};

// The app's log: the lines of every process at every level that core keeps
// (docs/spec/11-platform-services.md).
export type PanelLogs = {
	// Calls the listener first with the lines kept, oldest first, and then
	// with the lines logged since; none twice and none left out. `failed` is
	// called when the lines cannot be read.
	subscribe(
		listener: (records: readonly LogRecord[]) => void,
		failed: (reason: unknown) => void,
	): Disposable;
};

// The app's settings, the ones the plugin contributes among them
// (docs/spec/11-platform-services.md).
export type PanelSettings = {
	// Calls `listener` with every setting's value by key, defaults filled
	// in: at once, since a panel renders only after they are read, and again
	// after each change.
	watch(
		listener: (values: Readonly<Record<string, unknown>>) => void,
	): Disposable;
	// Writes one of the plugin's own settings, as the settings screen does:
	// listeners hear it at once, and the app reports one that cannot be saved.
	// Throws for a key outside the plugin's namespace.
	set(key: string, value: unknown): void;
};

// The MCP servers and skills of the worktree's agents, and what is switched
// off (docs/spec/09-mcp-skills.md).
export type WorktreeAgentContext = {
	// What each provider that lists them finds.
	providers: readonly ProviderDiscovery[];
	toggles: LayeredToggles;
};

export type PanelAgentContext = {
	// Calls `listener` once both are read, and again after each change of what
	// is switched off. `failed` is called when they cannot be read. `refresh`
	// reads what the providers find anew, as after a config file changed.
	watch(
		listener: (context: WorktreeAgentContext) => void,
		failed: (reason: unknown) => void,
	): Disposable & { refresh(): void };
	// Switches an item, or without `name` the whole list, at one of the
	// worktree's layers; without `enabled` the layer stops setting it.
	set(change: {
		layer: ContextLayer;
		kind: ContextKind;
		name?: string;
		enabled?: boolean;
	}): Promise<void>;
};

// The annotations of the panel's worktree, which core holds and keeps
// anchored (docs/spec/06-git-review-pr.md). The calls reject with core's
// reason.
export type PanelAnnotations = {
	// Calls the listener with them, oldest first, as they are and after each
	// change, ones that follow the worktree's files included. `failed` is
	// called when they cannot be read or the files cannot be watched.
	watch(
		listener: (annotations: readonly Annotation[]) => void,
		failed: (reason: unknown) => void,
	): Disposable;
	// The new annotation's id.
	add(draft: AnnotationDraft): Promise<string>;
	update(id: string, change: AnnotationChange): Promise<void>;
	remove(id: string): Promise<void>;
	// Sends the user's open ones to the review chat, or without a review the
	// worktree's active chat, as one message.
	send(): Promise<void>;
	// Adds a question and sends it at once: to the review's agent, which
	// answers in its thread, or without a review with the open ones to the
	// active chat. The new annotation's id.
	ask(draft: AnnotationDraft): Promise<string>;
	// The annotation the worktree's views have selected: the review panel
	// and the editor follow each other. `compose` opens its note field, to
	// ask about it or to say how to fix it.
	select(selection: AnnotationSelection): void;
	watchSelected(
		listener: (selection: AnnotationSelection | undefined) => void,
	): Disposable;
};

export type AnnotationSelection = {
	id: string;
	compose?: "ask" | "fix";
	// Shows it in the editor too, opening its diff.
	reveal: boolean;
};

// The worktree's review (docs/spec/14-review.md). The calls reject with
// core's reason.
export type PanelReview = {
	// Calls the listener with the review, null while there is none, and after
	// each change. `failed` is called when it cannot be read.
	watch(
		listener: (review: ReviewView | null) => void,
		failed: (reason: unknown) => void,
	): Disposable;
	// What the start card offers.
	prepare(): Promise<ReviewStart>;
	start(options: {
		provider: string;
		references: readonly ReviewReference[];
		focus?: string | undefined;
		skill: boolean;
		// A config option to set on a new review chat, such as its model.
		config?: { id: string; value: string } | undefined;
	}): Promise<void>;
	addReference(reference: ReviewReference): Promise<void>;
	// Asks the review's agent about an annotation; waits in the chat's queue
	// while its turn runs, as Fix and Re-review do.
	// Without text the annotation is the question.
	ask(id: string, text?: string): Promise<void>;
	// Sends findings to the review's agent to fix, with how the user wants
	// them fixed; a verification turn follows.
	fix(ids: readonly string[], note?: string): Promise<void>;
	// Has the agent check again findings a fix left sent.
	verify(ids: readonly string[]): Promise<void>;
	// What changed since the last reviewed commit, or the whole branch again
	// when nothing did.
	rereview(): Promise<void>;
	cancelQueued(id: string): Promise<void>;
	rebase(): Promise<void>;
	plan(ids: readonly string[]): Promise<PublishPlan>;
	// A summary written by the change requests' model from the picked ones.
	generateSummary(ids: readonly string[]): Promise<string>;
	// The verdict the host recorded, which can be less than the one asked.
	publish(
		ids: readonly string[],
		verdict: PublishVerdict,
		body: string,
	): Promise<{ url: string; verdict: PublishVerdict }>;
	// Replies in a reviewer's thread on the host.
	replyToHost(id: string, text: string): Promise<void>;
	// Asks the review's agent to draft replies or fixes for reviewers' threads.
	draftReplies(ids: readonly string[]): Promise<void>;
	// Discards a drafted reply or fix on a reviewer's thread.
	clearDraft(id: string): Promise<void>;
	// Starts an independent second opinion with another agent.
	secondOpinion(options: {
		provider: string;
		skill: boolean;
		config?: { id: string; value: string } | undefined;
	}): Promise<void>;
	// Reads the reviewers' comments on the request again.
	syncComments(): Promise<void>;
};

export type TypedCacheSnapshot<T> = {
	status: "idle" | "loading" | "ready" | "error";
	data?: T | undefined;
	updatedAt?: number | undefined;
	error?: string | undefined;
	errorKind?: ConnectorErrorKind | undefined;
	rateLimitedUntil?: number | undefined;
};

// A project's change requests as the shared cache holds them.
export type RequestsNews = {
	match: SourceControlMatch | undefined;
	snapshot: TypedCacheSnapshot<{ requests: ChangeRequest[] }>;
};

export type ConnectorClient<P extends ProtocolDefinition> = {
	request<M extends RequestName<P>>(
		method: M,
		params: ParamsIn<P, M>,
	): Promise<ResultOut<P, M>>;
};

export type ViewConnectors = {
	// Every connector contributed by loaded plugins, with icon URLs resolved.
	list(): Promise<readonly PluginConnector[]>;
	// Checks a connector's installation and sign-in state anew.
	status(connector: string): Promise<ConnectorReport>;
	// The connector choices kept for a project: `config` holds the merge
	// method and target branch of its change requests.
	projectConfig(projectId: string): Promise<ProjectConnectorConfig>;
	// Matches a project's `origin` remote (or override) to a source-control
	// connector.
	sourceControlFor(projectId: string): Promise<SourceControlMatch | undefined>;
	// Watches the change requests of a project's repository, open and settled,
	// in core's shared cache: the entry every panel, chip and badge reads, so
	// each extra watch costs no call. `match` is undefined while the project
	// has no source-control connector. Background priority is polled slowly,
	// for what is not in front of the user.
	watchRequests(
		projectId: string,
		listener: (news: RequestsNews) => void,
		priority?: CachePriority,
	): Disposable & { refresh(): Promise<void> };
	// The connector that serves the project's issues, with the repository it
	// reads; undefined without a choice, or for a repository it cannot read.
	issueTrackerFor(projectId: string): Promise<IssueTrackerMatch | undefined>;
	// Calls `listener` with it at once and again after the project's
	// connector choices change.
	watchIssueTracker(
		projectId: string,
		listener: (match: IssueTrackerMatch | undefined) => void,
	): Disposable;
	// An issue of the project's tracker by its key, as the tracker has it now.
	// Rejects when there is no tracker or the tracker does not know the key.
	issue(projectId: string, key: string): Promise<IssueDetail>;
	// Typed client calling a connector's service through core. A request the
	// connector fails rejects with a `ConnectorError`, whose kind says whether
	// signing in or waiting would help.
	client<P extends ProtocolDefinition>(
		connector: string,
		protocol: P,
	): ConnectorClient<P>;
	// Watches a resource in core's shared per-repository polling cache.
	watch<P extends ProtocolDefinition, M extends RequestName<P>>(
		spec: {
			connector: string;
			repository: string;
			resource: string;
			protocol: P;
			method: M;
			params: ParamsIn<P, M>;
			priority?: CachePriority | undefined;
		},
		listener: (snapshot: TypedCacheSnapshot<ResultOut<P, M>>) => void,
	): Disposable & { refresh(): Promise<void> };
	// Marks cached entries stale and refreshes any watched ones.
	invalidate(
		connector: string,
		repository?: string,
		resource?: string,
	): Promise<void>;
};

// Context keys a context menu adds where it opens.
export type MenuContext = Readonly<
	Record<string, string | boolean | undefined>
>;

// What a view's context menu opens on (`contextMenu`). As the menu opens, that
// thing becomes the one its commands act on, as their keys do: the element
// takes focus, unless focus is in it already, then `open` runs with the event,
// for what focus does not say, such as the message of a transcript. `close`
// runs once the chosen item has run, or the menu closed without one. While
// the menu is open the element shows that it is the menu's, unless `mark` is
// false, as for an area such as a code editor whose selection says it.
export type ContextMenuOptions = {
	// Context keys that say what it opened on, read once `open` has run.
	keys?: () => MenuContext;
	open?: (event: MouseEvent) => void;
	close?: () => void;
	mark?: boolean;
};

// What a workflow run starts from, filled in as the workflow's first input
// of its kind (docs/spec/10-workflows.md, Starting a run).
export type WorkflowItem =
	| { kind: "issue"; issue: IssueRef }
	| { kind: "change"; number: number }
	| { kind: "worktree"; id: string };

// Workflows (docs/spec/10-workflows.md): core's workflow requests, and
// `workflows.runChanged` and `workflows.changed` to follow them, and the
// app's Run workflow picker.
export type ViewWorkflows = Pick<
	Client<WorkflowUserProtocol>,
	"request" | "subscribe"
> & {
	// Opens the palette on the project's workflows, then on the inputs of the
	// one picked, with `item` filled in; only workflows that take it are
	// listed.
	start(project: string, item?: WorkflowItem): void;
	// Draws a plugin's step view (`workflowViews` in its manifest) of a
	// step's output in the element, any plugin's.
	view(view: string, shown: WorkflowViewData): Attachment<HTMLElement>;
};

// The step output a step view shows, with the run it is of.
export type WorkflowViewData = {
	readonly run: {
		readonly id: string;
		readonly workflow: string;
		readonly project: string;
	};
	readonly step: string;
	// Null while the step has not run.
	readonly output: Readonly<Record<string, unknown>> | null;
};

// What a step view gets (docs/spec/10-workflows.md, Plugins): the output
// it shows, and the plugin's backend.
export type WorkflowViewContext = WorkflowViewData & {
	backend<P extends ProtocolDefinition>(protocol: P): PluginBackendClient<P>;
};

export type WorkflowViewProps = { view: WorkflowViewContext };

// What every view a plugin draws gets, a section's included. Everything
// registered through it is disposed when the view closes.
export type PluginViewContext = {
	backend<P extends ProtocolDefinition>(protocol: P): PluginBackendClient<P>;
	readonly commands: {
		// Runs `handler` for a command the manifest contributes to this view,
		// while the view is on screen.
		register(command: string, handler: () => void): Disposable;
		// The current bindings for a command, including the user's overrides.
		keysFor(command: string): readonly string[];
		// Runs any command, as the palette does, such as another plugin's.
		run(command: string): void;
	};
	// Opens a yaa link, as a notification's click does: a worktree, a
	// project, or a section with a path, such as another plugin's page
	// (docs/spec/11-platform-services.md, Links).
	openLink(link: string): void;
	// Shows a page of the settings screen, such as `connectors`, at the row
	// `target` names, such as a setting's key or a connector's id.
	openSettings(page: string, target?: string): void;
	// Gives the app's list keys to the view's list while the view is in front:
	// its panel focused, its overlay open or its section shown. One list per
	// view.
	list(navigation: ListNavigation): Disposable;
	// Gives the element a context menu: the items at `location`, any plugin's
	// (`menus` in the manifest), whose `when` read `keys` over the window's
	// context. A right click, or the Menu key or Shift F10 on what has focus,
	// opens the menu of the innermost element with one.
	contextMenu(
		location: string,
		options?: ContextMenuOptions,
	): Attachment<HTMLElement>;
	readonly settings: PanelSettings;
	readonly connectors: ViewConnectors;
	readonly workflows: ViewWorkflows;
};

// What every view a plugin draws gets for the checkout it works in, whatever
// shows it.
export type CheckoutContext = PluginViewContext & {
	// Shows the panel that opens files, with the file in it.
	openDocument(document: OpenDocument): void;
	// Puts text on the system's clipboard, which web content cannot do itself.
	copy(text: string): Promise<void>;
	// The checkout's git, files and search, which core does, and what the
	// plugin keeps for it. A plugin needs no backend for these.
	readonly git: ViewGit;
	readonly files: ViewFiles;
	readonly search: ViewSearch;
	readonly storage: ViewStorage;
};

// An issue New issue created, in the tracker that serves the project.
export type CreatedIssue = { readonly tracker: string; readonly key: string };

// What New issue quotes under the typed line: a worktree's code, which the
// form links at its commit when a remote has it, or a log, such as terminal
// output or a failed check's, with a link to where it came from.
export type NewIssueQuote =
	| {
			readonly kind: "code";
			readonly path: string;
			readonly source: AnnotationSource;
			readonly startLine: number;
			readonly endLine: number;
			// The language's id, for the code block.
			readonly language: string;
			readonly text: string;
	  }
	| {
			readonly kind: "log";
			readonly title: string;
			readonly text: string;
			readonly url?: string | undefined;
	  };

// The app's New issue form for an overview panel's project
// (docs/spec/04-connectors.md, New issue).
export type ProjectNewIssue = {
	// Opens the form, empty.
	open(): void;
	// Calls `listener` with each issue the form creates for the project, such
	// as to tint its row.
	watchCreated(listener: (issue: CreatedIssue) => void): Disposable;
};

// An issue an agent drafted in one of the worktree's chats
// (docs/spec/05-agents-chat.md, Issue drafts).
export type ChatIssueDraft = IssueDraft & { readonly sessionId: string };

// The same for a worktree's views, which may open it quoting what is
// selected. A chat's issue drafts are
// created, edited and discarded through it too; each decides the draft.
export type ViewNewIssue = Omit<ProjectNewIssue, "open"> & {
	open(quote?: NewIssueQuote): void;
	// Opens the form filled in with the draft in place of what it held;
	// creating there decides the draft.
	edit(draft: ChatIssueDraft): void;
	// Creates the issue as drafted, then starts a worktree from it if
	// `start`. Rejects with what failed, such as a required field the draft
	// leaves empty.
	create(draft: ChatIssueDraft, start: boolean): Promise<void>;
	discard(draft: ChatIssueDraft): Promise<void>;
};

// What every view of a worktree gets: the checkout is the worktree's.
export type ViewContext = CheckoutContext & {
	// The worktree the view is for.
	readonly worktree: Worktree;
	// The project the worktree belongs to.
	readonly project: ViewProject;
	readonly newIssue: ViewNewIssue;
	// Asks whether to archive the worktree or delete it, saying what
	// deleting would lose (docs/spec/02-worktrees.md).
	archiveOrDeleteWorktree(): void;
};

// The project of a view's worktree.
export type ViewProject = Pick<Project, "id" | "name" | "defaultBranch">;

// What one panel gets, in the grid of the view's worktree.
export type PanelContext = ViewContext & {
	readonly agents: PanelAgents;
	readonly agentContext: PanelAgentContext;
	readonly annotations: PanelAnnotations;
	readonly review: PanelReview;
	// Brings the worktree's panel of this kind into view, in whichever of its
	// views has it, or adds it when none does.
	showPanel(panel: string): void;
	// The system's picker for files: their absolute paths, none when
	// cancelled.
	pickFiles(): Promise<readonly string[]>;
	// Shows an element in the panel's header in place of its title, such as
	// tabs.
	readonly header: Attachment<HTMLElement>;
	// Closing the panel by command, as with Ctrl W, first asks `handler` to
	// close something inside it; false lets the panel close.
	handleClose(handler: () => boolean): Disposable;
	// Closes the panel, without asking `handleClose`.
	close(): void;
	// For a panel whose manifest entry has `opensFiles`: takes the files to
	// open, the latest one asked for before it was there included.
	// For a panel whose manifest says it shows terminals: takes the ones to
	// show, latest first called with one asked for before it was there.
	handleShowTerminal(handler: (id: string) => void): Disposable;
	handleOpenDocument(handler: (document: OpenDocument) => void): Disposable;
	// For a panel that opens files: says which file it has on screen, or that
	// it has none. Saying it again has the views that follow show it again.
	showsFile(path: string | undefined): void;
	// Calls `listener` with the file the worktree's editor has on screen, at
	// once and each time the editor says it; undefined while it has none.
	watchShownFile(listener: (path: string | undefined) => void): Disposable;
	// Opens the palette on the source, while the panel's worktree is open.
	pick(source: PickSource): void;
	readonly terminals: PanelTerminals;
	readonly logs: PanelLogs;
	// Marks an element as a widget that takes the keyboard, such as a terminal
	// or a code editor: while focus is inside it, only the keys the app keeps
	// there reach commands (the `keyboard.terminalAppKeys` or
	// `keyboard.editorAppKeys` setting). Every other key goes to the widget,
	// except, while `takesText`, always true when left out, says keys are not
	// text, as in a vim editor's normal mode: then the leader, and in an
	// editor the `keyboard.editorNormalKeys` setting's, reach commands, which
	// see no `inputFocus`.
	captureKeys(
		widget: CapturingWidget,
		takesText?: () => boolean,
	): Attachment<HTMLElement>;
	// Marks an element whose text flash jump reads from `read`, called as
	// flash opens, instead of from the element's own content.
	jumpText(read: () => JumpText | undefined): Attachment<HTMLElement>;
};

export type PanelProps = { panel: PanelContext };

// What a project panel sees of its project: the project as listed, and the
// state of each of its worktrees by id; one not named is idle.
export type ProjectSnapshot = {
	readonly project: Project;
	readonly states: Readonly<Partial<Record<string, WorktreeState>>>;
};

// The tokens and agent time of the view's project, by worktree
// (docs/spec/08-usage-cost.md).
export type ProjectUsage = {
	// Calls `listener` with the usage by worktree, the latest turn first, of
	// the turns that ended in the last `days` days, or of all of them when
	// `days` is null; again after each change. Only worktrees with such turns
	// are listed. `failed` is called when it cannot be read.
	watch(
		days: number | null,
		listener: (worktrees: readonly ProjectWorktreeUsage[]) => void,
		failed: (reason: unknown) => void,
	): Disposable;
};

// What one project panel gets, in the grid of its project's overview. It has
// no worktree: what a worktree's panel does with git, files and storage it
// does with the project's main checkout, and what it keeps is the project's.
export type ProjectPanelContext = CheckoutContext & {
	readonly project: {
		readonly id: string;
		// Calls `listener` with the project at once and after each change.
		watch(listener: (snapshot: ProjectSnapshot) => void): Disposable;
		// Opens an open worktree, or restores and opens an archived one; one
		// that is deleted stays as it is. `command`, one of a worktree panel's,
		// then runs there, as from the palette.
		openWorktree(worktree: string, command?: string): void;
		// Opens the worktree of a change request's branch whose head is `ref`
		// of origin: the one git has the branch checked out in, listed first
		// when made outside yaa, or a new one with the branch fetched or
		// fast-forwarded, never detached. Then runs `command` as
		// `openWorktree` does. The app says where it opened and shows
		// problems.
		openWorktreeForRef(branch: string, ref: string, command?: string): void;
		// Opens the naming step for a new worktree started from the issue, which
		// the worktree keeps. Problems are shown by the app.
		createWorktreeFromIssue(issue: IssueSummary): void;
		// Shows the project's page in the settings screen at the row `target`
		// names: `tracker`, `sign-in` for signing in to the chosen tracker, or
		// the key of one of the tracker's `projectFields`.
		openSettings(target?: string): void;
		// The issue trackers the project can choose, as its page lists them.
		issueTrackers(): Promise<readonly PluginConnector[]>;
		// Makes the connector the project's issue tracker.
		chooseIssueTracker(connector: string): void;
	};
	readonly providers: PanelAgents["providers"];
	readonly usage: ProjectUsage;
	readonly newIssue: ProjectNewIssue;
	// Shows an element in the panel's header in place of its title.
	readonly header: Attachment<HTMLElement>;
	// As on a worktree's panel.
	handleClose(handler: () => boolean): Disposable;
	// Opens the palette on the source, while the panel's overview is on screen.
	pick(source: PickSource): void;
};

export type ProjectPanelProps = { panel: ProjectPanelContext };

// What one overlay gets. It is mounted when opened and destroyed when closed.
export type OverlayContext = ViewContext & {
	// Closes the overlay and gives focus back to where it was before.
	close(): void;
};

export type OverlayProps = { overlay: OverlayContext };

// What stands on screen for a scene to walk on, in the window's CSS pixels:
// the panels of the grid, and the floor, the top of the footer.
export type SceneSurfaces = {
	readonly panels: readonly ScenePanel[];
	readonly floor: number;
};

// A group of panels on screen: its box, and the kind of the panel in front,
// such as `chat`.
export type ScenePanel = JumpRect & { readonly kind: string | undefined };

// Something on screen a scene may take hold of for a moment: an icon or a
// short label the app picked (docs/decisions/0128-yap-asshole-mode.md). The
// scene never gets the element; the app moves a copy of it over the window
// and puts it back.
export type SceneProp = {
	readonly kind: "icon" | "text";
	// Where it is at rest, in the window's CSS pixels.
	readonly box: JumpRect;
	// Shows it `x`, `y` CSS pixels from its place, turned `angle` radians
	// about its middle, over the window, until moved again or put back.
	move(x: number, y: number, angle: number): void;
	// Glides it back to its place.
	putBack(): void;
};

// What one scene gets (docs/decisions/0123-yap-and-scenes.md). It is mounted
// when its command reveals it and destroyed when closed, and stays open
// across worktrees and sections. Clicks pass through it except on elements
// that set `pointer-events: auto`.
export type SceneContext = Pick<
	PluginViewContext,
	"backend" | "commands" | "settings"
> & {
	readonly storage: PluginStorage;
	// Calls `listener` with the surfaces at once and after each change, such
	// as a resize or a panel moved.
	watchSurfaces(listener: (surfaces: SceneSurfaces) => void): Disposable;
	// The icons and short labels on screen now, not covered by anything.
	// What the scene moved goes back when it closes.
	findProps(): readonly SceneProp[];
	// Marks an element as a game that takes the keyboard while focused: only
	// the `keyboard.gameAppKeys` setting's keys reach commands.
	readonly captureKeys: Attachment<HTMLElement>;
	close(): void;
};

export type SceneProps = { scene: SceneContext };

// JSON values the plugin keeps app-wide, outside any worktree.
export type PluginStorage = {
	get(key: string): Promise<unknown>;
	set(key: string, value: unknown): Promise<void>;
};

// A breadcrumb step a plugin section sets after its own root crumb.
export type SectionCrumb = {
	label: string;
	// Optional SVG file inside the plugin folder.
	icon?: string | undefined;
	mono?: boolean | undefined;
};

export type SectionProjectsState = {
	readonly projects: readonly Project[];
	readonly selectedProjectId: string | undefined;
	readonly selectedWorktreeId: string | undefined;
};

export type SectionProjects = {
	watch(listener: (state: SectionProjectsState) => void): Disposable;
	openWorktree(projectId: string, worktreeId: string): void;
};

// The knowledge base, as the user may use it (docs/spec/16-knowledge-base.md):
// the Knowledge section's requests, and `kb.changed` to read again after.
export type KnowledgeBaseView = Pick<
	Client<KbUserProtocol>,
	"request" | "subscribe"
>;

// What one top-level section gets. One component mounts the main content and
// portals its left-menu drawer and header-end controls into the shell.
// A model of a connected agent or of a model server that answers, which a
// section offers where a feature runs on one, such as a bot or a knowledge
// space.
export type ModelOption = {
	readonly choice: ModelChoice;
	// The agent's or the server's name, which a list puts its models under.
	readonly group: string;
	// The model's name.
	readonly label: string;
	// Whether it may read local-only knowledge spaces: a model server on
	// this computer, or one the user allows.
	readonly private: boolean;
};

export type ViewModels = {
	// The models every connected agent and every model server offer; each
	// is checked, which takes seconds.
	list(): Promise<readonly ModelOption[]>;
};

export type SectionContext = PluginViewContext & {
	// Portals the section's left-menu content into the shell's drawer.
	readonly menu: Attachment<HTMLElement>;
	// Portals optional controls into the right end of the content header.
	readonly headerEnd: Attachment<HTMLElement>;
	// Updates the breadcrumbs after the section's root crumb.
	setCrumbs(crumbs: readonly SectionCrumb[]): void;
	pick(source: PickSource): void;
	// The section's pages, each named by a path, as in the yaa link
	// `section/<section>/<path>` (docs/spec/03-plugins.md).
	readonly links: {
		// Shows the page of each path sent to the section: a yaa link's, from
		// a notification's click or from outside yaa, or a page Go back or Go
		// forward returns to. `listener` gets one that came before the section
		// mounted first.
		watch(listener: (path: string) => void): Disposable;
		// Says which page the section shows, as the path `watch` would get to
		// show it again, each time it changes: navigation history records each
		// page, so Go back and Go forward step through them. With `replace`,
		// the page takes the place of the section's current entry instead of
		// adding one, as when moving the selection through a list.
		visit(path: string, options?: { replace?: boolean }): void;
	};
	readonly storage: PluginStorage;
	readonly projects: SectionProjects;
	readonly kb: KnowledgeBaseView;
	readonly models: ViewModels;
};

export type SectionProps = { section: SectionContext };

// The tokens and agent time of the view's worktree
// (docs/spec/08-usage-cost.md).
export type WorktreeUsage = {
	// Calls `listener` with what each provider's agent used on each model, the
	// most agent time first, an empty list before the first turn ends; again
	// after each change. `failed` is called when it cannot be read.
	watch(
		listener: (groups: readonly UsageGroup[]) => void,
		failed: (reason: unknown) => void,
	): Disposable;
};

// The subscription limits of the agents on the view's worktree's machine,
// and the worktree's active chat (docs/spec/08-usage-cost.md).
export type SubscriptionLimits = {
	// Calls `listener` with them as last read, and again after each change.
	// `failed` is called when they cannot be read.
	watch(
		listener: (quota: WorktreeQuota) => void,
		failed: (reason: unknown) => void,
	): Disposable;
	// Reads every agent's limits anew; the watchers get them.
	refresh(): Promise<void>;
};

// What one footer item gets: it is drawn in the footer while its worktree is
// the open one, and everything it registered is disposed with it. The footer
// sizes and aligns its SVG icons: it lays out as a flex row and sets neither
// an icon size nor `align-items`.
export type FooterItemContext = {
	readonly worktree: Worktree;
	readonly project: ViewProject;
	// Shows the worktree's panel of this kind full screen for a look, the
	// view on screen's own or one that leaves again with the full screen.
	peekPanel(panel: string): void;
	// The providers the loaded plugins contribute, as a panel's agents list
	// them.
	providers: PanelAgents["providers"];
	readonly usage: WorktreeUsage;
	readonly quota: SubscriptionLimits;
	readonly connectors: ViewConnectors;
};

export type FooterItemProps = { item: FooterItemContext };

export type PluginUi = {
	// One component per panel the manifest contributes to a worktree's grid,
	// keyed by panel id.
	panels?: Record<string, Component<PanelProps>>;
	// The same for the panels it contributes to a project's overview, which
	// get a project panel's context.
	projectPanels?: Record<string, Component<ProjectPanelProps>>;
	// The same for overlays, keyed by overlay id.
	overlays?: Record<string, Component<OverlayProps>>;
	// The same for sections, keyed by section id.
	sections?: Record<string, Component<SectionProps>>;
	// The same for footer items, keyed by item id.
	footerItems?: Record<string, Component<FooterItemProps>>;
	// The same for scenes, keyed by scene id.
	scenes?: Record<string, Component<SceneProps>>;
	// The same for workflow step views, keyed by view id.
	workflowViews?: Record<string, Component<WorkflowViewProps>>;
};
