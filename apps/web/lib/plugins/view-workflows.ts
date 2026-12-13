import type { Disposable } from "@yaa/contracts/protocol";
import type {
	ViewWorkflows,
	WorkflowItem,
	WorkflowViewData,
} from "@yaa/plugin-api/ui";
import type { Attachment } from "svelte/attachments";
import type { CoreConnection } from "../core-connection.ts";

// The app's Run workflow picker, which any view can open.
export type WorkflowStarter = {
	start(project: string, item?: WorkflowItem): void;
};

// The same, and plugins' step views, which any view can draw.
export type WorkflowsHost = WorkflowStarter & {
	view(view: string, shown: WorkflowViewData): Attachment<HTMLElement>;
};

// A view's `workflows`: core's workflow requests and events, its listeners
// gone with the view.
export const createViewWorkflows = ({
	core,
	host,
	track,
}: {
	core: CoreConnection;
	host: WorkflowsHost;
	track(disposable: Disposable): Disposable;
}): ViewWorkflows => ({
	request: core.client.request,
	subscribe: (event, listener) => track(core.client.subscribe(event, listener)),
	start: host.start,
	view: host.view,
});
