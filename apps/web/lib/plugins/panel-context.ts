import type { PluginProvider } from "@yaa/contracts/plugin-manifest";
import type {
	OpenDocument,
	PanelContext,
	PickSource,
} from "@yaa/plugin-api/ui";
import type { PanelFrame } from "@yaa/ui/dock";
import { captureKeys } from "../commands/index.ts";
import { jumpText } from "../flash/index.ts";
import type { TerminalLinks } from "../terminals/index.ts";
import { createPanelAgentContext } from "./panel-agent-context.ts";
import { createPanelAgents } from "./panel-agents.ts";
import { createPanelAnnotations } from "./panel-annotations.ts";
import type { PanelHandlers } from "./panel-handlers.ts";
import { createPanelLogs } from "./panel-logs.ts";
import { createPanelReview } from "./panel-review.ts";
import type { SelectedAnnotations } from "./selected-annotations.ts";
import type { ShownFiles } from "./shown-files.ts";
import { createSubscriptionLimits } from "./subscription-limits.ts";
import { createViewContext, type ViewContextOptions } from "./view-context.ts";

type PanelContextOptions = Omit<ViewContextOptions, "view"> & {
	terminals: TerminalLinks;
	// What panels registered for files to open.
	files: PanelHandlers<OpenDocument>;
	// What panels registered for terminals to show.
	shownTerminals: PanelHandlers<string>;
	showTerminal(id: string): void;
	pick(source: PickSource): void;
	providers(): Promise<readonly PluginProvider[]>;
	shownFiles: ShownFiles;
	selectedAnnotations: SelectedAnnotations;
	showPanel(kind: string): void;
	frame: PanelFrame;
	kind: string;
};

// The context of one plugin panel. `dispose` undoes everything the panel
// registered through it.
export const createPanelContext = ({
	terminals,
	files,
	shownTerminals,
	showTerminal,
	pick,
	providers,
	shownFiles,
	selectedAnnotations,
	showPanel,
	frame,
	kind,
	...view
}: PanelContextOptions): { context: PanelContext; dispose(): void } => {
	const { core, worktree } = view;
	const {
		context: shared,
		track,
		dispose,
	} = createViewContext({
		...view,
		view: kind,
	});
	const { client } = core;

	// Stands for this panel, which takes back the file it shows as it closes.
	const self = {};
	track({ dispose: () => shownFiles.show(worktree.id, undefined, self) });
	track({
		dispose: () => {
			frame.setFolded(false);
			frame.setSummary(undefined);
		},
	});

	const context: PanelContext = {
		...shared,
		agents: createPanelAgents({
			client,
			worktree: worktree.id,
			project: view.project.id,
			providers,
			track,
			quota: createSubscriptionLimits({ core, worktree: worktree.id, track }),
		}),
		agentContext: createPanelAgentContext({
			core,
			worktree: worktree.id,
			track,
		}),
		annotations: createPanelAnnotations({
			core,
			worktree: worktree.id,
			files: shared.files,
			track,
			selected: selectedAnnotations,
		}),
		review: createPanelReview({ core, worktree: worktree.id, track }),
		showPanel,
		async pickFiles() {
			return (await client.request("dialog.pickFiles", {})).paths;
		},
		header: frame.header,
		handleClose: (handler) => track({ dispose: frame.handleClose(handler) }),
		close: frame.close,
		setFolded: frame.setFolded,
		setSummary: frame.setSummary,
		handleShowTerminal: (handler) =>
			track(shownTerminals.register(worktree.id, kind, handler)),
		handleOpenDocument: (handler) =>
			track(files.register(worktree.id, kind, handler)),
		showsFile: (path) => shownFiles.show(worktree.id, path, self),
		watchShownFile: (listener) =>
			track(shownFiles.watch(worktree.id, listener)),
		pick,
		terminals: {
			watch: (listener) => track(terminals.watch(worktree.id, listener)),
			create: () => terminals.create(worktree.id),
			show: showTerminal,
			close: terminals.close,
			connect(id, screen) {
				const link = terminals.connect(id, screen);
				const { dispose } = track(link);
				return { ...link, dispose };
			},
		},
		logs: createPanelLogs({ core, track }),
		captureKeys,
		jumpText,
	};

	return { context, dispose };
};
