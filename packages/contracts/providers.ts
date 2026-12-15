import * as z from "zod";
import { reportedTokens } from "./agent-events.ts";

// What an agent provider says about its agent (docs/spec/05-agents-chat.md).
// The plugin host checks what a plugin returns against these.

// What a provider declares in its manifest; the UI hides the rest.
// `discovery`: it lists the MCP servers and skills its agent loads;
// `usage-log`: it reads what each request of a session used from the agent's
// own record (docs/decisions/0107-provider-reads-its-own-usage.md);
// `quota`: it reads how much of its subscription's limits is used
// (docs/spec/08-usage-cost.md);
// `mcp-toggling` and `skill-toggling`: its agent leaves out the ones yaa
// switches off; with `mcp-tool-hiding` too, a server switched off still
// starts but its tools are left out (docs/spec/09-mcp-skills.md).
export const providerCapability = z.enum([
	"resume",
	"effort",
	"usage",
	"usage-log",
	"quota",
	"discovery",
	"mcp-toggling",
	"mcp-tool-hiding",
	"skill-toggling",
]);

export const detection = z.discriminatedUnion("installed", [
	z.strictObject({ installed: z.literal(true), version: z.string() }),
	// `problem` says what is missing and what to do about it.
	z.strictObject({ installed: z.literal(false), problem: z.string() }),
]);

export const authStatus = z.discriminatedUnion("state", [
	// `account` names what pays, such as a subscription or an API key.
	z.strictObject({
		state: z.literal("signed-in"),
		account: z.string().optional(),
	}),
	z.strictObject({ state: z.literal("signed-out") }),
	// The agent cannot say; a session may still work.
	z.strictObject({ state: z.literal("unknown") }),
]);

// Where the agent finds an MCP server or a skill: its config for the user,
// its config for this repository, or a file in the worktree's folder.
export const contextLevel = z.enum(["user", "project", "worktree"]);

// An MCP server or skill an agent's configuration names.
export const discoveredItem = z.strictObject({
	name: z.string().min(1),
	level: contextLevel,
	// The file or folder that names it, for the user to look at.
	source: z.string(),
	description: z.string().optional(),
	// False when the agent's own configuration leaves it out, such as a
	// project's MCP server the user has not approved; yaa cannot turn it on.
	active: z.boolean(),
	// Added by yaa itself, which can therefore switch it off for any agent.
	builtIn: z.boolean().optional(),
});

export const discovery = z.strictObject({
	mcpServers: z.array(discoveredItem),
	skills: z.array(discoveredItem),
});

// What one request to a model used, from the agent's own record of a session
// (docs/decisions/0107-provider-reads-its-own-usage.md).
export const requestUsage = z.strictObject({
	// When the request ended, in epoch milliseconds.
	at: z.number(),
	// The model that served it, which `Auto` and an orchestrator's subagents
	// make differ from the one picked.
	model: z.string().min(1),
	tokens: reportedTokens,
});

export const requestUsages = z.array(requestUsage);

// One limit of a subscription: how much of it is used over a time window
// that starts over (docs/spec/08-usage-cost.md).
export const quotaWindow = z.strictObject({
	// What it limits, as people read it: "5-hour", "Weekly", "Fable weekly".
	name: z.string().min(1),
	// The group of models it belongs to, for an agent that limits each group
	// on its own.
	group: z.string().min(1).optional(),
	// How much of it is used, from 0 to 1.
	used: z.number().min(0).max(1),
	// When it starts over, in epoch milliseconds; left out while nothing is
	// used of it.
	resetsAt: z.number().optional(),
	// The models it limits, each as the agent labels it among its model
	// choices or as the start of such a label before a space ("Fable" for
	// "Fable 5.2"); left out when it limits them all.
	models: z.array(z.string().min(1)).optional(),
});

// What a provider reads of its agent's subscription limits.
export const quota = z.strictObject({
	// The plan, as people read it: "Max 5×".
	plan: z.string().min(1).optional(),
	windows: z.array(quotaWindow),
	// How much of the money it may spend past its limits is spent, from 0 to
	// 1, for a subscription that has it switched on.
	extra: z.number().min(0).max(1).optional(),
});

// What a provider read, or why it could not; core leaves out the providers
// whose agent is not on a subscription.
export const providerQuota = z.discriminatedUnion("state", [
	z.strictObject({
		state: z.literal("read"),
		provider: z.string(),
		quota,
		// When it was read, in epoch milliseconds.
		at: z.number(),
	}),
	z.strictObject({
		state: z.literal("failed"),
		provider: z.string(),
		problem: z.string(),
	}),
]);

// What yaa switches off for one session, by name.
export const switchedOff = z.strictObject({
	mcpServers: z.array(z.string()),
	skills: z.array(z.string()),
});

const launch = {
	args: z.array(z.string()).optional(),
	// Added to the environment core starts the agent in.
	env: z.record(z.string(), z.string()).optional(),
	// Sent as `_meta` with the ACP request that opens or resumes the session.
	sessionMeta: z.record(z.string(), z.unknown()).optional(),
};

// How core starts the agent process, which speaks ACP over its stdio.
export const agentSpawn = z.discriminatedUnion("run", [
	z.strictObject({
		run: z.literal("command"),
		command: z.string().min(1),
		...launch,
	}),
	// The plugin's agent module (`agent` in its manifest), run with Node.
	z.strictObject({ run: z.literal("module"), ...launch }),
]);

// A provider as the app shows it: whether a chat can start with it.
export const providerStatus = z.discriminatedUnion("state", [
	z.object({ state: z.literal("missing"), problem: z.string() }),
	z.object({
		state: z.literal("signed-out"),
		version: z.string(),
	}),
	z.object({
		state: z.literal("ready"),
		version: z.string(),
		account: z.string().optional(),
	}),
]);

// What core knows of a provider on one machine: its status as last checked,
// left out until a check ends, and whether a check is running.
export const providerCheck = z.object({
	provider: z.string(),
	status: providerStatus.optional(),
	checking: z.boolean(),
});

// What core knows of each provider on a worktree's machine, in the order the
// plugins contribute them, and the agent the worktree's project starts new
// chats with, if it names one that is contributed.
export const providerStatuses = z.object({
	providers: z.array(providerCheck),
	defaultAgent: z.string().optional(),
});

// Where a project's config names the agent its new chats start with.
export const DEFAULT_AGENT_KEY = "agent.default";

// The agent a project's config names for its new chats, if any.
export const readDefaultAgent = (
	config: Readonly<Record<string, unknown>>,
): string | undefined => {
	const value = config[DEFAULT_AGENT_KEY];
	return typeof value === "string" && value !== "" ? value : undefined;
};

// An agent as the settings screen shows it: whether a session opens with it,
// and the models it then offers.
export const agentReport = z.discriminatedUnion("state", [
	z.object({ state: z.literal("missing"), problem: z.string() }),
	// `how` says how to sign in.
	z.object({
		state: z.literal("signed-out"),
		version: z.string(),
		how: z.string(),
	}),
	z.object({
		state: z.literal("connected"),
		version: z.string(),
		account: z.string().optional(),
		models: z.array(z.object({ value: z.string(), label: z.string() })),
		// The model a new session starts on.
		model: z.string().optional(),
		// The ACP config option id for selecting the model.
		modelConfigId: z.string().optional(),
	}),
	z.object({ state: z.literal("failed"), problem: z.string() }),
]);

export type AgentReport = z.infer<typeof agentReport>;
export type ProviderCapability = z.infer<typeof providerCapability>;
export type Detection = z.infer<typeof detection>;
export type AuthStatus = z.infer<typeof authStatus>;
export type AgentSpawn = z.infer<typeof agentSpawn>;
export type ProviderStatus = z.infer<typeof providerStatus>;
export type ProviderCheck = z.infer<typeof providerCheck>;
export type ProviderStatuses = z.infer<typeof providerStatuses>;
export type ContextLevel = z.infer<typeof contextLevel>;
export type DiscoveredItem = z.infer<typeof discoveredItem>;
export type Discovery = z.infer<typeof discovery>;
export type RequestUsage = z.infer<typeof requestUsage>;
export type QuotaWindow = z.infer<typeof quotaWindow>;
export type Quota = z.infer<typeof quota>;
export type ProviderQuota = z.infer<typeof providerQuota>;
export type SwitchedOff = z.infer<typeof switchedOff>;
