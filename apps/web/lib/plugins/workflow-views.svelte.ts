import type {
	WorkflowViewContext,
	WorkflowViewData,
	WorkflowViewProps,
} from "@yaa/plugin-api/ui";
import { mount, unmount } from "svelte";
import type { Attachment } from "svelte/attachments";
import type { CoreClient } from "../core-connection.ts";
import type { MountedView } from "../mounted-view.ts";
import PluginWorkflowView from "./PluginWorkflowView.svelte";
import { createPluginBackend, createTracking } from "./plugin-backend.ts";
import type { PluginRegistry } from "./plugin-registry.svelte.ts";

export type MountedWorkflowView = MountedView<
	WorkflowViewContext,
	WorkflowViewProps
>;

// Plugins' step views (docs/spec/10-workflows.md, Plugins), which any
// plugin's view draws into one of its elements, such as the workflows
// plugin beside an Ask: the contributing plugin's component, swapped on a
// hot reload like any view.
export const createWorkflowViews = ({
	registry,
	client,
}: {
	registry: Pick<PluginRegistry, "owner" | "views">;
	client: CoreClient;
}) => {
	const mountView = (
		view: string,
		shown: WorkflowViewData,
	): MountedWorkflowView =>
		registry.views.mount({
			plugin: registry.owner("workflowView", view),
			title: ({ contributes }) =>
				contributes.workflowViews.find(({ id }) => id === view)?.title,
			prepare(manifest, module) {
				const component = module.workflowView(view);
				return () => {
					const { track, dispose } = createTracking();
					return {
						component,
						context: {
							...shown,
							backend: createPluginBackend(client, manifest.id, track),
						},
						dispose,
					};
				};
			},
		});

	return (view: string, shown: WorkflowViewData): Attachment<HTMLElement> =>
		(target) => {
			let mounted: MountedWorkflowView | undefined;
			let missing: string | undefined;
			try {
				mounted = mountView(view, shown);
			} catch (error) {
				missing = error instanceof Error ? error.message : String(error);
			}
			const app = mount(PluginWorkflowView, {
				target,
				props: { mounted, missing },
			});
			return () => {
				void unmount(app);
				mounted?.dispose();
			};
		};
};
