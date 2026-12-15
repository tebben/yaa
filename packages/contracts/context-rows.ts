import {
	type ContextKind,
	type ContextLayer,
	type LayeredToggles,
	NO_TOGGLES,
	type ProviderDiscovery,
	resolveToggle,
} from "./agent-context.ts";
import type { PluginProvider } from "./plugin-manifest.ts";
import type { ContextLevel, ProviderCapability } from "./providers.ts";

// What the MCP and skills lists show: the finds of every provider, merged
// by name, and what switching each does for each agent
// (docs/spec/09-mcp-skills.md). The settings screen and the chat's list
// share it.

export type ListedProvider = Pick<
	PluginProvider,
	"id" | "title" | "capabilities"
>;

// What an agent does with an item switched off: leaves it out, starts the
// server but hides its tools, or loads it all the same.
export type AgentResult = "leaves-out" | "hides-tools" | "loads-anyway";

// One name, whichever providers find it.
export type Row = {
	name: string;
	description: string | undefined;
	// The levels it was found at, and where.
	levels: ContextLevel[];
	sources: string[];
	// Each agent that would load it, and what switching it off does there.
	agents: { title: string; result: AgentResult }[];
	// The agents whose own configuration leaves it out.
	offIn: string[];
	// Added by yaa itself.
	builtIn: boolean;
	// Whether it is on, as seen from the layer shown.
	enabled: boolean;
	// The layer that says so, undefined when none does.
	from: ContextLayer | undefined;
	// Set at the layer shown, which can then stop setting it.
	setHere: boolean;
	// A more specific layer of this worktree that says otherwise.
	overriddenBy: ContextLayer | undefined;
	// Whether switching it does anything for one of its agents.
	switchable: boolean;
	// About how many tokens of context a session spends on it, where known:
	// a skill's name and description, which every session carries.
	tokens: number | undefined;
};

export type ToggleList = {
	kind: ContextKind;
	rows: Row[];
	// How many of the rows an agent would load.
	on: number;
	// About how many tokens the rows that load spend, where known.
	tokens: number | undefined;
	// Whether the layer shown sets anything in the list.
	setHere: boolean;
};

const TOGGLING = {
	mcpServers: "mcp-toggling",
	skills: "skill-toggling",
} as const satisfies Record<ContextKind, ProviderCapability>;

// The layers, the most specific first.
const LAYERS: readonly ContextLayer[] = ["worktree", "project", "app"];

// What applies at a layer: the more specific ones say nothing there.
const seenFrom = (
	toggles: LayeredToggles,
	layer: ContextLayer,
): LayeredToggles => {
	const shown = LAYERS.indexOf(layer);
	const at = (one: ContextLayer) =>
		LAYERS.indexOf(one) >= shown ? toggles[one] : NO_TOGGLES;
	return { app: at("app"), project: at("project"), worktree: at("worktree") };
};

const unique = <T>(values: readonly T[]) => [...new Set(values)];

// A rough count: about four characters a token.
const tokensOf = (name: string, description: string | undefined) =>
	Math.ceil((name.length + (description?.length ?? 0)) / 4);

const resultOf = (
	kind: ContextKind,
	builtIn: boolean,
	{ capabilities }: ListedProvider,
): AgentResult => {
	// yaa leaves its own server out itself, whatever the agent can do.
	if (builtIn) return "leaves-out";
	if (!capabilities.includes(TOGGLING[kind])) return "loads-anyway";
	return kind === "mcpServers" && capabilities.includes("mcp-tool-hiding")
		? "hides-tools"
		: "leaves-out";
};

// Whether an agent with this result would load the row.
const loads = (row: Row, result: AgentResult) =>
	row.enabled || result === "loads-anyway";

// How many of the rows `agent` loads: every row that agent finds and its
// configuration allows, less those it leaves out. Without an agent, the
// rows any agent would load.
const counted = (rows: readonly Row[], agent: string | undefined) =>
	rows.filter((row) =>
		row.agents.some(
			({ title, result }) =>
				(agent === undefined || title === agent) && loads(row, result),
		),
	);

export const toggleList = (
	kind: ContextKind,
	found: readonly ProviderDiscovery[],
	providers: readonly ListedProvider[],
	toggles: LayeredToggles,
	layer: ContextLayer,
	// Count for this agent only, as the chat does for its own.
	agent?: string,
): ToggleList => {
	const finds = found.flatMap((result) => {
		if (!result.found) return [];
		const provider = providers.find(({ id }) => id === result.provider);
		if (provider === undefined) return [];
		return result.discovery[kind].map((item) => ({ item, provider }));
	});
	const seen = seenFrom(toggles, layer);
	const rows = [...Map.groupBy(finds, ({ item }) => item.name)].map(
		([name, all]): Row => {
			const builtIn = all.some(({ item }) => item.builtIn);
			const active = all.filter(({ item }) => item.active);
			const agents = unique(active.map(({ provider }) => provider)).map(
				(provider) => ({
					title: provider.title,
					result: resultOf(kind, builtIn, provider),
				}),
			);
			const here = resolveToggle(seen, kind, name);
			const effective = resolveToggle(toggles, kind, name);
			const description = all.find(({ item }) => item.description)?.item
				.description;
			return {
				name,
				description,
				levels: unique(all.map(({ item }) => item.level)),
				sources: unique(all.map(({ item }) => item.source)),
				agents,
				offIn: unique(
					all
						.filter(({ item }) => !item.active)
						.map(({ provider }) => provider.title),
				),
				builtIn,
				enabled: here.enabled,
				from: here.layer,
				setHere: toggles[layer][kind].items[name] !== undefined,
				overriddenBy:
					effective.enabled === here.enabled ? undefined : effective.layer,
				switchable: agents.some(({ result }) => result !== "loads-anyway"),
				tokens: kind === "skills" ? tokensOf(name, description) : undefined,
			};
		},
	);
	rows.sort(
		(a, b) =>
			Number(b.builtIn) - Number(a.builtIn) || a.name.localeCompare(b.name),
	);
	const loading = counted(rows, agent);
	const list = toggles[layer][kind];
	return {
		kind,
		rows,
		on: loading.length,
		tokens:
			kind === "skills"
				? loading.reduce((sum, { tokens }) => sum + (tokens ?? 0), 0)
				: undefined,
		setHere: list.all !== undefined || Object.keys(list.items).length > 0,
	};
};

// Whether `agent` loads the row, as the chat counts for its own agent.
export const agentLoads = (row: Row, agent: string) =>
	row.agents.some(({ title, result }) => title === agent && loads(row, result));

const PLACES = { user: "home", project: "repo", worktree: "repo" } as const;

// What a row says under its name: where it was found, which agents load
// it, its cost; and, apart, the agents that load it even when off, and
// those whose own configuration leaves it out.
export const rowNotes = (row: Row) => ({
	meta: [
		row.builtIn
			? "built in"
			: unique(row.levels.map((level) => PLACES[level])).join(", "),
		row.agents.map(({ title }) => title).join(", "),
		...(row.tokens === undefined ? [] : [`~${row.tokens} tokens`]),
	]
		.filter((part) => part !== "")
		.join(" · "),
	keptBy: row.agents
		.filter(({ result }) => result === "loads-anyway")
		.map(({ title }) => title),
	offIn: row.agents.length === 0 ? row.offIn : [],
});
