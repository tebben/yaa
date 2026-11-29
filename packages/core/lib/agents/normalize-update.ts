import type {
	SessionConfigOption,
	SessionUpdate,
	ToolCallContent,
	ToolCallLocation,
	Usage,
} from "@agentclientprotocol/sdk/unstable";
import type { AgentEvent } from "@yaa/contracts/agent-events";

type ToolOutput = NonNullable<
	Extract<AgentEvent, { type: "tool.update" }>["output"]
>[number];

// ACP marks absent fields with null as well as by leaving them out.
const present = <T>(value: T | null | undefined): T | undefined =>
	value ?? undefined;

const output = (content: ToolCallContent): ToolOutput | undefined => {
	switch (content.type) {
		case "content":
			return content.content.type === "text"
				? { type: "text", text: content.content.text }
				: undefined;
		case "diff":
			return {
				type: "diff",
				path: content.path,
				oldText: present(content.oldText),
				newText: content.newText,
			};
		case "terminal":
			return { type: "terminal", terminalId: content.terminalId };
		case "session":
			return undefined;
	}
};

const outputs = (content: ToolCallContent[] | null | undefined) =>
	content?.flatMap((item) => output(item) ?? []);

// The longest text kept of a tool call's argument.
const INPUT_TEXT_MAX = 300;

// A tool call's short arguments by name: text, numbers and flags. Nested
// values are left out, as are the long ones an edit carries.
const toolInput = (raw: unknown) => {
	if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
		return undefined;
	}
	const input: Record<string, string | number | boolean> = {};
	for (const [name, value] of Object.entries(raw)) {
		if (typeof value === "string") {
			input[name] =
				value.length > INPUT_TEXT_MAX
					? `${value.slice(0, INPUT_TEXT_MAX)}…`
					: value;
		} else if (typeof value === "number" || typeof value === "boolean") {
			input[name] = value;
		}
	}
	return Object.keys(input).length === 0 ? undefined : input;
};

// What Claude Code's adapter says in `_meta` about the call: the tool's name,
// such as `Grep` or `mcp__github__list_issues`.
const toolName = (meta: Record<string, unknown> | null | undefined) => {
	const claude = meta?.["claudeCode"];
	if (typeof claude !== "object" || claude === null) return undefined;
	const name = (claude as Record<string, unknown>)["toolName"];
	return typeof name === "string" ? name : undefined;
};

// The model Claude Code's adapter says a usage update belongs to.
const usageModel = (meta: Record<string, unknown> | null | undefined) =>
	typeof meta?.["_claude/model"] === "string"
		? meta["_claude/model"]
		: undefined;

const locations = (list: ToolCallLocation[] | null | undefined) =>
	list?.map(({ path, line }) => ({ path, line: present(line) }));

type SelectOptions = Extract<
	SessionConfigOption,
	{ type: "select" }
>["options"];

// What Copilot CLI says in a model's `_meta` about what using it costs, such
// as `15x` for a model that counts as fifteen premium requests.
const usageNote = (meta: Record<string, unknown> | null | undefined) =>
	typeof meta?.["copilotUsage"] === "string" ? meta["copilotUsage"] : undefined;

// The values an option offers, each once, as its first entry names it: a value
// is what picks a choice, and Copilot CLI lists the model `auto` twice.
const choices = (options: SelectOptions) => {
	const entries = options.flatMap((entry) =>
		"group" in entry ? entry.options : [entry],
	);
	const offered = new Map<string, (typeof entries)[number]>();
	for (const entry of entries) {
		if (!offered.has(entry.value)) offered.set(entry.value, entry);
	}
	return Array.from(offered.values(), (entry) => ({
		value: entry.value,
		label: entry.name,
		description: present(entry.description) || undefined,
		detail: usageNote(entry._meta),
	}));
};

const configOption = (option: SessionConfigOption) => ({
	id: option.id,
	name: option.name,
	category: present(option.category),
	value: option.currentValue,
	choices: option.type === "select" ? choices(option.options) : undefined,
});

export const configEvent = (options: SessionConfigOption[]): AgentEvent => ({
	type: "config",
	options: options.map(configOption),
});

export const turnTokens = (usage: Usage | null | undefined) =>
	usage == null
		? undefined
		: {
				input: usage.inputTokens,
				output: usage.outputTokens,
				total: usage.totalTokens,
				thought: present(usage.thoughtTokens),
				cacheRead: present(usage.cachedReadTokens),
				cacheWrite: present(usage.cachedWriteTokens),
			};

// One ACP session update as the normalized event the app sees
// (docs/spec/05-agents-chat.md), or undefined for updates the app does not
// use: the user's own message replayed, and updates for capabilities core
// does not advertise.
export const normalizeUpdate = (
	update: SessionUpdate,
): AgentEvent | undefined => {
	switch (update.sessionUpdate) {
		case "agent_message_chunk":
		case "agent_thought_chunk":
			if (update.content.type !== "text") return undefined;
			return {
				type:
					update.sessionUpdate === "agent_message_chunk"
						? "message"
						: "thinking",
				text: update.content.text,
			};
		case "tool_call":
			return {
				type: "tool.start",
				toolCallId: update.toolCallId,
				title: update.title,
				kind: update.kind,
				name: toolName(update._meta),
				input: toolInput(update.rawInput),
				status: update.status ?? "pending",
				locations: locations(update.locations),
				output: outputs(update.content),
			};
		case "tool_call_update": {
			const fields = {
				toolCallId: update.toolCallId,
				title: present(update.title),
				kind: present(update.kind),
				name: toolName(update._meta),
				input: toolInput(update.rawInput),
				locations: locations(update.locations),
				output: outputs(update.content),
			};
			const status = present(update.status);
			return status === "completed" || status === "failed"
				? { type: "tool.end", ...fields, status }
				: { type: "tool.update", ...fields, status };
		}
		case "plan":
			return {
				type: "plan",
				entries: update.entries.map(({ content, priority, status }) => ({
					content,
					priority,
					status,
				})),
			};
		case "available_commands_update":
			return {
				type: "commands",
				commands: update.availableCommands.map(
					({ name, description, input }) => ({
						name,
						description,
						hint: present(input?.hint),
					}),
				),
			};
		case "session_info_update":
			return update.title == null
				? undefined
				: { type: "title", title: update.title };
		case "config_option_update":
			return configEvent(update.configOptions);
		case "usage_update":
			return {
				type: "usage",
				used: update.used,
				size: update.size,
				model: usageModel(update._meta),
				cost:
					update.cost == null
						? undefined
						: { amount: update.cost.amount, currency: update.cost.currency },
			};
		default:
			return undefined;
	}
};
