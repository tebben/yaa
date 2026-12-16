import { pluginFileUrl } from "@yaa/contracts/app-urls";
import type {
	PluginConnector,
	PluginProvider,
} from "@yaa/contracts/plugin-manifest";
import type {
	PanelSettings,
	PickSource,
	SectionContext,
	SectionCrumb,
	SectionProjects,
} from "@yaa/plugin-api/ui";
import type { Attachment } from "svelte/attachments";
import type { ListViews } from "../commands/index.ts";
import type { CoreConnection } from "../core-connection.ts";
import { modelList } from "../settings/index.ts";
import type { Crumb } from "../shell/crumb.ts";
import type { PanelHandlers } from "./panel-handlers.ts";
import {
	createPluginBackend,
	createPluginSettings,
	createTracking,
} from "./plugin-backend.ts";
import type { SectionSlots } from "./plugin-sections.ts";
import { createPluginStorage } from "./plugin-storage.ts";
import type { SectionLinks } from "./section-links.ts";
import { createViewConnectors } from "./view-connectors.ts";
import { createViewWorkflows, type WorkflowsHost } from "./view-workflows.ts";

export const SECTION_SCOPE = "__section__";

export type SectionContextOptions = {
	core: CoreConnection;
	settings: PanelSettings;
	connectors: () => Promise<readonly PluginConnector[]>;
	commands: PanelHandlers<void>;
	keysFor(command: string): readonly string[];
	contextMenu: SectionContext["contextMenu"];
	runCommand(command: string): void;
	openLink(link: string): void;
	openSettings(page: string, target?: string): void;
	lists: ListViews;
	pick(source: PickSource): void;
	projects: SectionProjects;
	plugin: string;
	revision: number | undefined;
	sectionId: string;
	sectionTitle: string;
	sectionIcon: string;
	declared: ReadonlySet<string>;
	slots: SectionSlots;
	onCrumbs(crumbs: readonly Crumb[]): void;
	links: SectionLinks;
	workflows: WorkflowsHost;
	providers(): Promise<readonly PluginProvider[]>;
};

// Portals an element rendered inside a plugin section into a shell target
// (left drawer or header end). Reading `target()` inside the attachment tracks
// reactive changes when the drawer collapses and opens again.
const portal =
	(target: () => HTMLElement | undefined): Attachment<HTMLElement> =>
	(node) => {
		const host = target();
		if (host !== undefined) host.appendChild(node);
		return () => node.remove();
	};

// The context of one mounted top-level plugin section. `dispose` undoes every
// registration made through it.
export const createSectionContext = ({
	core,
	settings,
	connectors,
	commands,
	keysFor,
	contextMenu,
	runCommand,
	openLink,
	openSettings,
	lists,
	pick,
	projects,
	plugin,
	revision,
	sectionId,
	sectionTitle,
	sectionIcon,
	declared,
	slots,
	onCrumbs,
	links,
	workflows,
	providers,
}: SectionContextOptions): { context: SectionContext; dispose(): void } => {
	const { client } = core;
	const { track, dispose } = createTracking();
	track({ dispose: () => links.leave(sectionId) });
	const rootCrumb: Crumb = { icon: sectionIcon, label: sectionTitle };
	onCrumbs([rootCrumb]);

	const context: SectionContext = {
		menu: portal(slots.menu),
		headerEnd: portal(slots.headerEnd),
		setCrumbs(crumbs: readonly SectionCrumb[]) {
			onCrumbs([
				rootCrumb,
				...crumbs.map(
					(crumb): Crumb => ({
						label: crumb.label,
						...(crumb.icon === undefined
							? {}
							: { icon: pluginFileUrl(plugin, crumb.icon, revision) }),
						...(crumb.mono === undefined ? {} : { mono: crumb.mono }),
					}),
				),
			]);
		},
		backend: createPluginBackend(client, plugin, track),
		commands: {
			keysFor,
			run: runCommand,
			register(command, handler) {
				if (!declared.has(command)) {
					throw new Error(
						`Plugin ${plugin} registered ${command}, which its manifest does not contribute to section ${sectionId}`,
					);
				}
				return track(commands.register(SECTION_SCOPE, command, handler));
			},
		},
		contextMenu,
		openLink,
		openSettings,
		links: {
			watch: (listener) => track(links.watch(sectionId, listener)),
			visit: (path, options) =>
				links.visit(sectionId, path, options?.replace ?? false),
		},
		list: (navigation) =>
			track(lists.register(SECTION_SCOPE, sectionId, navigation)),
		pick,
		settings: createPluginSettings(settings, plugin, track),
		storage: createPluginStorage(client, plugin),
		projects: {
			watch: (listener) => track(projects.watch(listener)),
			openWorktree: projects.openWorktree,
		},
		connectors: createViewConnectors({ core, connectors, track }),
		workflows: createViewWorkflows({ core, host: workflows, track }),
		kb: {
			request: client.request,
			subscribe: (event, listener) => track(client.subscribe(event, listener)),
		},
		models: {
			async list() {
				const [agents, { servers }] = await Promise.all([
					Promise.all(
						(await providers()).map(async ({ id, title }) => ({
							id,
							title,
							report: await client
								.request("providers.inspect", { provider: id })
								.catch(() => undefined),
						})),
					),
					client.request("servers.list", {}),
				]);
				return modelList(
					agents,
					await Promise.all(
						servers.map(async (server) => ({
							server,
							report: await client
								.request("servers.check", { id: server.id })
								.catch(() => undefined),
						})),
					),
				);
			},
		},
	};

	return { context, dispose };
};
