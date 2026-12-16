import {
	type ContextKind,
	type ContextLayer,
	type ContextToggles,
	type LayeredToggles,
	type ProviderDiscovery,
	resolveToggle,
	setToggle,
	YAA_SERVER,
} from "@yaa/contracts/agent-context";
import { errorMessage } from "@yaa/contracts/errors";
import type { PluginProvider } from "@yaa/contracts/plugin-manifest";
import type { DiscoveredItem, Discovery } from "@yaa/contracts/providers";
import type { ContextScope, ContextStore } from "../storage/context-store.ts";
import {
	maySwitchOff,
	type SessionContext,
	sessionContext,
	UNLISTED,
} from "./session-context.ts";

export type AgentContextOptions = {
	store: ContextStore;
	// A listed worktree's folder and its project, whose main checkout is the
	// repository; throws for one that is gone.
	worktree(id: string): { path: string; project: string; repository: string };
	// yaa's own MCP server is the `agents.yaaTools` setting: what each of the
	// worktree's settings layers says, undefined where it says nothing, and
	// how one is changed (docs/spec/09-mcp-skills.md).
	yaaTools: {
		layers(worktree: string): Record<ContextLayer, boolean | undefined>;
		set(worktree: string, layer: ContextLayer, enabled?: boolean): void;
		onChange(listener: () => void): void;
	};
	// The providers the loaded plugins contribute.
	providers: readonly PluginProvider[] | (() => readonly PluginProvider[]);
	discover(
		provider: string,
		folders: { cwd: string; repository: string },
	): Promise<Discovery>;
};

// yaa's own server, as it lists beside what a provider finds.
const builtIn: DiscoveredItem = {
	name: YAA_SERVER,
	level: "user",
	source: "Added by yaa",
	description: "yaa's tools for worktrees, reviews and plugins",
	active: true,
	builtIn: true,
};

// What a session opens with, each part as soon as it is known: starting the
// agent needs `off`, and `loaded` only says what it then loads.
export type SessionOpening = {
	// Whether the session gets yaa's own MCP server.
	tools: boolean;
	off: Promise<SessionContext["off"]>;
	loaded: Promise<SessionContext["loaded"]>;
};

export type ContextChange = {
	worktree: string;
	layer: ContextLayer;
	kind: ContextKind;
	name?: string | undefined;
	enabled?: boolean | undefined;
};

// The MCP servers and skills of each worktree's agents
// (docs/spec/09-mcp-skills.md): what the providers find, what the user
// switched off at each layer, and what a session opens with.
export const createAgentContext = ({
	store,
	worktree: listed,
	yaaTools,
	providers,
	discover,
}: AgentContextOptions) => {
	const listeners = new Set<() => void>();
	const listing = () =>
		(typeof providers === "function" ? providers() : providers).filter(
			({ capabilities }) => capabilities.includes("discovery"),
		);

	const folders = (worktree: string) => {
		const { path, repository } = listed(worktree);
		return { cwd: path, repository };
	};

	const scope = (worktree: string, layer: ContextLayer): ContextScope => {
		switch (layer) {
			case "app":
				return { layer };
			case "project":
				return { layer, project: listed(worktree).project };
			case "worktree":
				return { layer, worktree };
		}
	};

	// A layer's toggles with yaa's own server as its setting says.
	const layerOf = (
		worktree: string,
		layer: ContextLayer,
		yaa: boolean | undefined,
	): ContextToggles => {
		const stored = store.get(scope(worktree, layer));
		return yaa === undefined
			? stored
			: setToggle(stored, "mcpServers", YAA_SERVER, yaa);
	};

	const toggles = (worktree: string): LayeredToggles => {
		const yaa = yaaTools.layers(worktree);
		return {
			app: layerOf(worktree, "app", yaa.app),
			project: layerOf(worktree, "project", yaa.project),
			worktree: layerOf(worktree, "worktree", yaa.worktree),
		};
	};

	const changed = () => {
		for (const listener of listeners) listener();
	};
	yaaTools.onChange(changed);

	return {
		toggles,
		set({ worktree, layer, kind, name, enabled }: ContextChange) {
			const yaa = kind === "mcpServers" && name === YAA_SERVER;
			// Setting a whole list takes the layer's own items off, yaa's too.
			if (yaa || (kind === "mcpServers" && name === undefined)) {
				yaaTools.set(worktree, layer, yaa ? enabled : undefined);
			}
			if (!yaa) {
				const at = scope(worktree, layer);
				store.set(at, setToggle(store.get(at), kind, name, enabled));
			}
			changed();
		},
		onChange(listener: () => void) {
			listeners.add(listener);
		},
		// Each listing provider's finds; one that fails says why, and the
		// others still count.
		discover(worktree: string): Promise<ProviderDiscovery[]> {
			const where = folders(worktree);
			return Promise.all(
				listing().map(({ id: provider }) =>
					discover(provider, where).then(
						(discovery): ProviderDiscovery => ({
							provider,
							found: true,
							discovery: {
								...discovery,
								mcpServers: [builtIn, ...discovery.mcpServers],
							},
						}),
						(error: unknown): ProviderDiscovery => ({
							provider,
							found: false,
							problem: errorMessage(error),
						}),
					),
				),
			);
		},
		// Whether the worktree's sessions get yaa's own server.
		yaaServer(worktree: string): boolean {
			return resolveToggle(toggles(worktree), "mcpServers", YAA_SERVER).enabled;
		},
		// A provider that lists nothing has its agent load what its
		// configuration says.
		forSession(worktree: string, provider: string): SessionOpening {
			const nothingOff = Promise.resolve(UNLISTED.off);
			const set = toggles(worktree);
			const tools = resolveToggle(set, "mcpServers", YAA_SERVER).enabled;
			const declared = listing().find(({ id }) => id === provider);
			if (declared === undefined) {
				return {
					tools,
					off: nothingOff,
					loaded: Promise.resolve(undefined),
				};
			}
			const found = discover(provider, folders(worktree)).then((discovery) =>
				sessionContext(discovery, set, declared.capabilities),
			);
			const added = tools ? [YAA_SERVER] : [];
			return {
				tools,
				off: maySwitchOff(set, declared.capabilities)
					? found.then(({ off }) => off)
					: nothingOff,
				loaded: found.then(
					({ loaded }) =>
						loaded && {
							...loaded,
							mcpServers: [...added, ...loaded.mcpServers],
						},
				),
			};
		},
	};
};

export type AgentContext = ReturnType<typeof createAgentContext>;
