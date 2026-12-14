import type { PluginConnector } from "@yaa/contracts/plugin-manifest";
import type { Worktree } from "@yaa/contracts/projects";
import type { Disposable } from "@yaa/contracts/protocol";
import type {
	ChatIssueDraft,
	CheckoutContext,
	CreatedIssue,
	OpenDocument,
	PanelSettings,
	PluginViewContext,
	ProjectNewIssue,
	ViewContext,
	ViewNewIssue,
	ViewProject,
	ViewStorage,
} from "@yaa/plugin-api/ui";
import type { ListViews } from "../commands/index.ts";
import type { CoreConnection } from "../core-connection.ts";
import type { QuotedFrom } from "../new-issue/index.ts";
import type { PanelHandlers } from "./panel-handlers.ts";
import {
	createPluginBackend,
	createPluginSettings,
	createTracking,
} from "./plugin-backend.ts";
import { createViewConnectors } from "./view-connectors.ts";
import { createViewWorkflows, type WorkflowsHost } from "./view-workflows.ts";
import type { ViewWorktrees } from "./view-worktree.ts";

export type CheckoutContextOptions = {
	core: CoreConnection;
	settings: PanelSettings;
	connectors: () => Promise<readonly PluginConnector[]>;
	// What views registered for their commands.
	commands: PanelHandlers<void>;
	keysFor(command: string): readonly string[];
	contextMenu: PluginViewContext["contextMenu"];
	runCommand(command: string): void;
	openLink(link: string): void;
	openDocument(document: OpenDocument): void;
	openSettings(page: string, target?: string): void;
	lists: ListViews;
	worktrees: ViewWorktrees;
	// The panel kind or overlay id of this view.
	view: string;
	plugin: string;
	// The commands the plugin contributes to this view.
	declared: ReadonlySet<string>;
	// The worktree id git, files and search read from.
	checkout: string;
	// The scope key under which commands and lists are registered.
	scope: string;
	storage?: ViewStorage;
	workflows: WorkflowsHost;
};

export type ViewContextOptions = Omit<
	CheckoutContextOptions,
	"checkout" | "scope" | "storage"
> & {
	worktree: Worktree;
	project: ViewProject;
	archiveOrDeleteWorktree(): void;
	newIssue: NewIssueHost;
};

// What every view of a checkout gets (`git`, `files`, `search`, `storage`,
// `commands`, `list`, `backend`, `settings`, `connectors`). `track` takes
// what else the view registers, and `dispose` undoes all of it.
export const createCheckoutContext = ({
	core,
	settings,
	connectors,
	commands,
	keysFor,
	contextMenu,
	runCommand,
	openLink,
	openDocument,
	openSettings,
	lists,
	worktrees,
	view,
	plugin,
	declared,
	checkout,
	scope,
	storage,
	workflows,
}: CheckoutContextOptions) => {
	const { client } = core;
	const { track, dispose } = createTracking();
	const {
		git,
		files,
		search,
		storage: worktreeStorage,
	} = worktrees({ plugin, worktree: checkout, track });

	const context: CheckoutContext = {
		git,
		files,
		search,
		storage: storage ?? worktreeStorage,
		backend: createPluginBackend(client, plugin, track),
		commands: {
			keysFor,
			run: runCommand,
			register(command, handler) {
				if (!declared.has(command)) {
					throw new Error(
						`Plugin ${plugin} registered ${command}, which its manifest does not contribute to this view`,
					);
				}
				return track(commands.register(scope, command, handler));
			},
		},
		openDocument,
		openSettings,
		contextMenu,
		openLink,
		async copy(text) {
			await client.request("clipboard.write", { text });
		},
		list: (navigation) => track(lists.register(scope, view, navigation)),
		settings: createPluginSettings(settings, plugin, track),
		connectors: createViewConnectors({ core, connectors, track }),
		workflows: createViewWorkflows({ core, host: workflows, track }),
	};

	return { context, track, dispose };
};

// The app's New issue form, for any project, quoting what a worktree's view
// selected, and deciding its chats' issue drafts.
export type NewIssueHost = {
	open(project: string, quoted?: QuotedFrom): void;
	watchCreated(
		project: string,
		listener: (issue: CreatedIssue) => void,
	): Disposable;
	editDraft(project: string, draft: ChatIssueDraft): void;
	createDraft(
		project: string,
		draft: ChatIssueDraft,
		start: boolean,
	): Promise<void>;
	discardDraft(draft: ChatIssueDraft): Promise<void>;
};

// The form for an overview panel's project, its listeners gone with the
// panel.
export const projectNewIssue = (
	host: NewIssueHost,
	project: string,
	track: (disposable: Disposable) => Disposable,
): ProjectNewIssue => ({
	open: () => host.open(project),
	watchCreated: (listener) => track(host.watchCreated(project, listener)),
});

// The same for a worktree's view, whose quotes are the worktree's.
const viewNewIssue = (
	host: NewIssueHost,
	project: string,
	worktree: string,
	track: (disposable: Disposable) => Disposable,
): ViewNewIssue => ({
	...projectNewIssue(host, project, track),
	open: (quote) =>
		host.open(project, quote === undefined ? undefined : { worktree, quote }),
	edit: (draft) => host.editDraft(project, draft),
	create: (draft, start) => host.createDraft(project, draft, start),
	discard: (draft) => host.discardDraft(draft),
});

// The part of a view's context that every worktree view has.
export const createViewContext = ({
	worktree,
	project,
	archiveOrDeleteWorktree,
	newIssue,
	...options
}: ViewContextOptions) => {
	const {
		context: checkout,
		track,
		dispose,
	} = createCheckoutContext({
		...options,
		checkout: worktree.id,
		scope: worktree.id,
	});
	const context: ViewContext = {
		...checkout,
		worktree,
		project,
		archiveOrDeleteWorktree,
		newIssue: viewNewIssue(newIssue, project.id, worktree.id, track),
	};

	return { checkout, context, track, dispose };
};
