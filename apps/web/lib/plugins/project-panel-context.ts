import type { IssueSummary } from "@yaa/contracts/issue-tracker";
import type {
	PluginConnector,
	PluginProvider,
} from "@yaa/contracts/plugin-manifest";
import type { Project } from "@yaa/contracts/projects";
import type { Disposable } from "@yaa/contracts/protocol";
import type {
	PickSource,
	ProjectPanelContext,
	ProjectSnapshot,
} from "@yaa/plugin-api/ui";
import type { PanelFrame } from "@yaa/ui/dock";
import { createProjectUsage } from "./project-usage.ts";
import {
	type CheckoutContextOptions,
	createCheckoutContext,
	type NewIssueHost,
	projectNewIssue,
} from "./view-context.ts";

// Where a project panel's commands and list registrations sit, apart from any
// worktree id.
export const overviewScope = (project: string) => `overview:${project}`;

type ProjectPanelContextOptions = Omit<
	CheckoutContextOptions,
	"checkout" | "scope" | "storage" | "view"
> & {
	project: Project;
	watchProject(
		project: string,
		listener: (snapshot: ProjectSnapshot) => void,
	): Disposable;
	openWorktree(worktree: string, command?: string): void;
	openWorktreeForRef(branch: string, ref: string, command?: string): void;
	createWorktreeFromIssue(issue: IssueSummary): void;
	openProjectSettings(target?: string): void;
	issueTrackers(): Promise<readonly PluginConnector[]>;
	chooseIssueTracker(connector: string): void;
	newIssue: NewIssueHost;
	providers(): Promise<readonly PluginProvider[]>;
	pick(source: PickSource): void;
	frame: PanelFrame;
	kind: string;
};

// The context of one plugin project panel on a project's overview. `dispose`
// undoes everything the panel registered through it.
export const createProjectPanelContext = ({
	project,
	watchProject,
	openWorktree,
	openWorktreeForRef,
	createWorktreeFromIssue,
	openProjectSettings,
	issueTrackers,
	chooseIssueTracker,
	newIssue,
	providers,
	pick,
	frame,
	kind,
	...shared
}: ProjectPanelContextOptions): {
	context: ProjectPanelContext;
	dispose(): void;
} => {
	const main = project.worktrees[0];
	if (main === undefined) {
		throw new Error(`Project ${project.id} has no main checkout`);
	}
	const { core, plugin } = shared;
	const { client } = core;
	const {
		context: checkout,
		track,
		dispose,
	} = createCheckoutContext({
		...shared,
		view: kind,
		checkout: main.id,
		scope: overviewScope(project.id),
		storage: {
			async get(key) {
				const { value } = await client.request("projectStorage.get", {
					plugin,
					project: project.id,
					key,
				});
				return value === null ? undefined : JSON.parse(value);
			},
			async set(key, value) {
				await client.request("projectStorage.set", {
					plugin,
					project: project.id,
					key,
					value: value === undefined ? null : JSON.stringify(value),
				});
			},
		},
	});

	const context: ProjectPanelContext = {
		...checkout,
		project: {
			id: project.id,
			watch: (listener) => track(watchProject(project.id, listener)),
			openWorktree,
			openWorktreeForRef,
			createWorktreeFromIssue,
			openSettings: openProjectSettings,
			issueTrackers,
			chooseIssueTracker,
		},
		providers,
		usage: createProjectUsage({ core, project: project.id, track }),
		newIssue: projectNewIssue(newIssue, project.id, track),
		header: frame.header,
		handleClose: (handler) => track({ dispose: frame.handleClose(handler) }),
		pick,
	};

	return { context, dispose };
};
