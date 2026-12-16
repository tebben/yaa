import type {
	ContextKind,
	ContextLayer,
	LayeredToggles,
} from "@yaa/contracts/agent-context";
import {
	type ListedProvider,
	type Row,
	type ToggleList,
	toggleList,
} from "@yaa/contracts/context-rows";
import { errorMessage } from "@yaa/contracts/errors";
import type { WorktreeAgentContext } from "@yaa/plugin-api/ui";
import type { CoreConnection } from "../core-connection.ts";

export const CONTEXT_KINDS: readonly { kind: ContextKind; title: string }[] = [
	{ kind: "mcpServers", title: "MCP servers" },
	{ kind: "skills", title: "Skills" },
];

// A row's key on the settings screen, as a setting's key is for the
// screen's selection and reveal.
export const contextKey = (kind: ContextKind, name: string) =>
	`context:${kind}:${name}`;

const parseKey = (key: string | undefined) => {
	const match = key?.match(/^context:(mcpServers|skills):(.+)$/);
	const kind = CONTEXT_KINDS.find((one) => one.kind === match?.[1])?.kind;
	const name = match?.[2];
	return kind === undefined || name === undefined ? undefined : { kind, name };
};

// What one layer says of a row: on, off, or nothing.
const layerValue = (
	toggles: LayeredToggles,
	layer: ContextLayer,
	kind: ContextKind,
	name: string,
) => {
	const list = toggles[layer][kind];
	const value = list.items[name] ?? list.all;
	return value === undefined ? undefined : { value };
};

type ContextListsOptions = {
	core: CoreConnection;
	// The worktree whose agents' finds the lists show, and the layer they
	// edit: the settings screen's scope.
	worktree: () => string | undefined;
	layer: () => ContextLayer;
	providers: () => readonly ListedProvider[];
};

// The MCP and skills page of the settings screen: what the scope's
// worktree's agents would load, and the switches at the screen's scope
// (docs/spec/09-mcp-skills.md).
export const createContextLists = ({
	core,
	worktree,
	layer,
	providers,
}: ContextListsOptions) => {
	let failure = $state<string>();
	const failed = (reason: unknown) => {
		failure = errorMessage(reason);
	};
	let providerFinds = $state.raw<WorktreeAgentContext["providers"]>();
	let toggles = $state.raw<LayeredToggles>();
	const context = $derived<WorktreeAgentContext | undefined>(
		providerFinds && toggles && { providers: providerFinds, toggles },
	);
	// Reads for the worktree shown, and drops a late answer for another.
	const readToggles = (id: string) => {
		core.client.request("context.toggles", { worktree: id }).then((read) => {
			if (worktree() === id) toggles = read;
		}, failed);
	};
	const readFinds = (id: string) => {
		core.client
			.request("context.discover", { worktree: id })
			.then(({ providers: read }) => {
				if (worktree() === id) providerFinds = read;
			}, failed);
	};
	$effect.root(() => {
		$effect(() => {
			const id = worktree();
			providerFinds = undefined;
			toggles = undefined;
			failure = undefined;
			if (id === undefined) return;
			readToggles(id);
			readFinds(id);
			const live = core.client.subscribe("context.changed", () =>
				readToggles(id),
			);
			const restart = core.onRestart(() => {
				readToggles(id);
				readFinds(id);
			});
			return () => {
				live.dispose();
				restart.dispose();
			};
		});
	});

	const listsOf = ({ providers: found, toggles }: WorktreeAgentContext) =>
		CONTEXT_KINDS.map(({ kind }) =>
			toggleList(kind, found, providers(), toggles, layer()),
		);
	const lists = $derived<readonly ToggleList[] | undefined>(
		context && listsOf(context),
	);

	const set = (kind: ContextKind, name?: string, enabled?: boolean) => {
		const id = worktree();
		if (id === undefined) return;
		failure = undefined;
		core.client
			.request("context.set", {
				worktree: id,
				layer: layer(),
				kind,
				...(name === undefined ? {} : { name }),
				...(enabled === undefined ? {} : { enabled }),
			})
			.catch(failed);
	};

	const rowOf = (key: string | undefined): Row | undefined => {
		const parsed = parseKey(key);
		return (
			parsed &&
			lists
				?.find(({ kind }) => kind === parsed.kind)
				?.rows.find(({ name }) => name === parsed.name)
		);
	};

	return {
		get lists() {
			return lists;
		},
		// The providers that could not list theirs, and why.
		get problems() {
			return (context?.providers ?? []).flatMap((result) =>
				result.found
					? []
					: [
							{
								provider:
									providers().find(({ id }) => id === result.provider)?.title ??
									result.provider,
								problem: result.problem,
							},
						],
			);
		},
		get failure() {
			return failure;
		},
		set,
		// Reads what the providers find anew, as after a config file changed.
		refresh: () => {
			const id = worktree();
			failure = undefined;
			if (id !== undefined) readFinds(id);
		},
		// The selected row and the value each layer gives it.
		selected(key: string | undefined) {
			const parsed = parseKey(key);
			const row = rowOf(key);
			if (parsed === undefined || row === undefined || context === undefined) {
				return undefined;
			}
			const { toggles } = context;
			return {
				kind: parsed.kind,
				row,
				values: {
					worktree: layerValue(toggles, "worktree", parsed.kind, row.name),
					project: layerValue(toggles, "project", parsed.kind, row.name),
					app: layerValue(toggles, "app", parsed.kind, row.name),
				},
			};
		},
		// Takes the row out of the screen's scope, so the layer below applies.
		reset(key: string | undefined) {
			const parsed = parseKey(key);
			if (parsed !== undefined && rowOf(key)?.setHere) {
				set(parsed.kind, parsed.name);
			}
		},
	};
};

export type ContextLists = ReturnType<typeof createContextLists>;
