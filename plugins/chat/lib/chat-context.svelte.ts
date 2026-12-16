import type { ContextKind } from "@yaa/contracts/agent-context";
import {
	agentLoads,
	type Row,
	type ToggleList,
	toggleList,
} from "@yaa/contracts/context-rows";
import type { PluginProvider } from "@yaa/contracts/plugin-manifest";
import type { PanelContext, WorktreeAgentContext } from "@yaa/plugin-api/ui";
import { isWorking } from "./agent-status.ts";
import type { Session } from "./sessions.svelte.ts";

const KINDS: readonly { kind: ContextKind; title: string }[] = [
	{ kind: "mcpServers", title: "MCP servers" },
	{ kind: "skills", title: "Skills" },
];

const CAPABILITY = {
	mcpServers: "mcp-toggling",
	skills: "skill-toggling",
} as const;

export type ChatContextList = ToggleList & {
	title: string;
	// What the chat's agent does about the whole list, where it cannot
	// switch it.
	warning: string | undefined;
};

type ChatContextOptions = {
	panel: PanelContext;
	session: () => Session | undefined;
	providers: () => readonly PluginProvider[];
	restart: () => void;
	failed: (reason: unknown) => void;
};

// The chat's MCP servers and skills: what its agent started with, and the
// worktree's switches, to change from the composer
// (docs/spec/09-mcp-skills.md). It reads only while its list is open.
export const createChatContext = ({
	panel,
	session,
	providers,
	restart,
	failed,
}: ChatContextOptions) => {
	let open = $state(false);
	let filter = $state("");
	// The row that has focus, which the keys act on.
	let focused = $state<{ kind: ContextKind; name: string }>();
	let filterField: HTMLInputElement | undefined;
	let context = $state.raw<WorktreeAgentContext>();
	let refreshWatch: (() => void) | undefined;
	$effect(() => {
		if (!open) return;
		const watch = panel.agentContext.watch((read) => {
			context = read;
		}, failed);
		refreshWatch = watch.refresh;
		return () => {
			refreshWatch = undefined;
			watch.dispose();
		};
	});

	const provider = $derived(
		providers().find(({ id }) => id === session()?.provider),
	);
	// What the agent started with, by name.
	const loaded = $derived(session()?.transcript.context);

	const warningOf = (kind: ContextKind) => {
		if (provider === undefined) return undefined;
		if (provider.capabilities.includes(CAPABILITY[kind])) return undefined;
		return kind === "mcpServers"
			? `${provider.title} loads every server but yaa`
			: `${provider.title} loads every skill`;
	};

	const lists = $derived.by<readonly ChatContextList[] | undefined>(() => {
		if (context === undefined) return undefined;
		const { providers: found, toggles } = context;
		return KINDS.map(({ kind, title }) => ({
			...toggleList(
				kind,
				found,
				providers(),
				toggles,
				"worktree",
				provider?.title,
			),
			title,
			warning: warningOf(kind),
		}));
	});

	const matches = (row: Row) =>
		row.name.toLowerCase().includes(filter.trim().toLowerCase());

	// The rows whose state differs from what the agent started with: those a
	// restart would change.
	const changes = $derived.by(() => {
		if (lists === undefined || loaded === undefined || provider === undefined)
			return 0;
		const { title } = provider;
		return lists.reduce(
			(sum, { kind, rows }) =>
				sum +
				rows.filter(
					(row) =>
						row.agents.some((agent) => agent.title === title) &&
						agentLoads(row, title) !== loaded[kind].includes(row.name),
				).length,
			0,
		);
	});

	const set = (kind: ContextKind, name?: string, enabled?: boolean) => {
		panel.agentContext
			.set({
				layer: "worktree",
				kind,
				...(name === undefined ? {} : { name }),
				...(enabled === undefined ? {} : { enabled }),
			})
			.catch(failed);
	};

	return {
		get open() {
			return open;
		},
		set open(next: boolean) {
			open = next;
			if (!next) {
				filter = "";
				focused = undefined;
			}
		},
		// What the chip says: what the agent started with, where its provider
		// lists it.
		get label() {
			return loaded === undefined
				? "MCP · skills"
				: `${loaded.mcpServers.length} MCP · ${loaded.skills.length} skills`;
		},
		get filter() {
			return filter;
		},
		set filter(text: string) {
			filter = text;
		},
		get lists() {
			return lists?.map((list) => ({
				...list,
				rows: list.rows.filter(matches),
			}));
		},
		get problems() {
			return (context?.providers ?? []).flatMap((result) =>
				result.found
					? []
					: [
							`${providers().find(({ id }) => id === result.provider)?.title ?? result.provider}: ${result.problem}`,
						],
			);
		},
		// The chat's agent, when the row is off yet that agent loads it.
		keptBy(row: Row) {
			const title = provider?.title;
			return title !== undefined && !row.enabled && agentLoads(row, title)
				? title
				: undefined;
		},
		get changes() {
			return changes;
		},
		// A restart waits for the turn to end.
		get canRestart() {
			const shown = session();
			return shown !== undefined && !isWorking(shown.transcript);
		},
		set,
		focus(kind: ContextKind, name: string) {
			focused = { kind, name };
		},
		isFocused(kind: ContextKind, name: string) {
			return focused?.kind === kind && focused.name === name;
		},
		// Where the filter is typed, which its key focuses.
		filterField: (element: HTMLInputElement) => {
			filterField = element;
			return () => {
				filterField = undefined;
			};
		},
		focusFilter() {
			filterField?.focus();
		},
		// The focused row's whole list on or off.
		switchAll(enabled: boolean) {
			if (focused !== undefined) set(focused.kind, undefined, enabled);
		},
		// The focused row back to what the project says.
		reset() {
			if (focused !== undefined) set(focused.kind, focused.name);
		},
		restart() {
			open = false;
			restart();
		},
		refresh() {
			refreshWatch?.();
		},
		// The project's page, at its row for the defaults.
		openDefaults() {
			open = false;
			panel.openSettings(`project:${panel.project.id}`, "mcp-skills");
		},
	};
};

export type ChatContext = ReturnType<typeof createChatContext>;
