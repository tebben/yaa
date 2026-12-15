// Providers, agent sessions and what agents load: part of the core protocol.
import * as z from "zod";
import {
	contextKind,
	contextLayer,
	layeredToggles,
	providerDiscovery,
} from "./agent-context.ts";
import {
	agentEvent,
	issueDraftDecision,
	promptAttachment,
	questionAnswer,
	queuedPrompt,
	sessionEvent,
} from "./agent-events.ts";
import { agentReport, providerStatus, providerStatuses } from "./providers.ts";

export const agentRequests = {
	// Whether a chat can start with a provider a plugin contributes, on the
	// machine the worktree is on, or on this one without a worktree. Core
	// keeps what it last found per machine; `providers.changed` says when it
	// changes.
	"providers.status": {
		params: z.object({
			provider: z.string(),
			worktree: z.string().exactOptional(),
		}),
		result: providerStatus,
	},
	// Checks the provider anew, as `providers.status` then answers.
	"providers.check": {
		params: z.object({
			provider: z.string(),
			worktree: z.string().exactOptional(),
		}),
		result: providerStatus,
	},
	// Answers without waiting for a check.
	"providers.list": {
		params: z.object({ worktree: z.string() }),
		result: providerStatuses,
	},
	// The latest version of the provider's agent, from the npm package its
	// manifest names for updates; asked anew on each call.
	"providers.latest": {
		params: z.object({ provider: z.string() }),
		result: z.object({ version: z.string() }),
	},
	// Opens a session without a prompt to see whether the provider's agent
	// is connected and which models it offers; takes seconds.
	"providers.inspect": {
		params: z.object({ provider: z.string() }),
		result: agentReport,
	},
	// What each provider that lists them finds for the worktree's agents,
	// read anew on each call (docs/spec/09-mcp-skills.md).
	"context.discover": {
		params: z.object({ worktree: z.string() }),
		result: z.object({ providers: z.array(providerDiscovery) }),
	},
	// What is switched off for the worktree, at each layer;
	// `context.changed` says when any layer changes.
	"context.toggles": {
		params: z.object({ worktree: z.string() }),
		result: layeredToggles,
	},
	// Switches an item, or without `name` the whole list, at a layer of the
	// worktree; without `enabled` the layer stops setting it.
	"context.set": {
		params: z.object({
			worktree: z.string(),
			layer: contextLayer,
			kind: contextKind,
			name: z.string().optional(),
			enabled: z.boolean().optional(),
		}),
		result: z.object({}),
	},
	// Starts the provider's agent in a worktree, with a session on it.
	// Runs the provider's login command in a new terminal of the worktree.
	"agent.signIn": {
		params: z.object({ worktree: z.string(), provider: z.string() }),
		result: z.object({ terminal: z.string() }),
	},
	// Runs the provider's update command in a terminal of the worktree;
	// core checks the agent again when it ends.
	"agent.update": {
		params: z.object({ worktree: z.string(), provider: z.string() }),
		result: z.object({ terminal: z.string() }),
	},
	"agent.start": {
		params: z.object({ worktree: z.string(), provider: z.string() }),
		result: z.object({ sessionId: z.string() }),
	},
	// The worktree's sessions with the events each has sent so far;
	// `agent.event` carries the ones that follow.
	"agent.sessions": {
		params: z.object({ worktree: z.string() }),
		result: z.object({
			sessions: z.array(
				z.object({
					sessionId: z.string(),
					worktree: z.string(),
					provider: z.string(),
					events: z.array(agentEvent),
				}),
			),
		}),
	},
	// The worktree's active chat, which a view sends to: the one made active
	// or started last, null while it has none. `agent.activated` follows each
	// change.
	"agent.active": {
		params: z.object({ worktree: z.string() }),
		result: z.object({ sessionId: z.string().nullable() }),
	},
	"agent.activate": {
		params: z.object({ sessionId: z.string() }),
		result: z.object({}),
	},
	// A panel of the user's starts showing the chat, with the window in front,
	// or stops. While one does, a turn that ends leaves no unread reply, and
	// one that is there is read.
	"agent.view": {
		params: z.object({ sessionId: z.string(), viewing: z.boolean() }),
		result: z.object({}),
	},
	// Accepts a message into core's queue. Dispatch and failures arrive as
	// `agent.event`; accepting a message does not mean its turn succeeded.
	"agent.prompt": {
		params: z.object({
			sessionId: z.string(),
			text: z.string(),
			attachments: z.array(promptAttachment),
		}),
		result: z.object({}),
	},
	// Sends a message into the turn that is running, where the agent takes
	// one (`capabilities.steering`); refused where it does not.
	"agent.steer": {
		params: z.object({
			sessionId: z.string(),
			text: z.string(),
			attachments: z.array(promptAttachment),
		}),
		result: z.object({}),
	},
	"agent.dequeue": {
		params: z.object({ sessionId: z.string(), id: z.string() }),
		result: queuedPrompt,
	},
	"agent.steerQueued": {
		params: z.object({ sessionId: z.string(), id: z.string() }),
		result: z.object({}),
	},
	// Sets one of the session's config options, such as its model; the
	// options as they are then arrive as a `config` event.
	"agent.setConfig": {
		params: z.object({
			sessionId: z.string(),
			configId: z.string(),
			value: z.string(),
		}),
		result: z.object({}),
	},
	// Ends the chat's agent and starts it again on the same session, so it
	// picks up what changed, such as the MCP servers switched off.
	// Refused while a turn runs.
	"agent.restart": {
		params: z.object({ sessionId: z.string() }),
		result: z.object({}),
	},
	"agent.cancel": {
		params: z.object({ sessionId: z.string() }),
		result: z.object({}),
	},
	"agent.answerPermission": {
		params: z.object({
			sessionId: z.string(),
			requestId: z.string(),
			optionId: z.string(),
		}),
		result: z.object({}),
	},
	"agent.answerQuestion": {
		params: z.object({
			sessionId: z.string(),
			requestId: z.string(),
			answer: questionAnswer,
		}),
		result: z.object({}),
	},
	// Publishes a file the chat's agent wrote outside the worktree as an
	// artifact; refused for any other path.
	"agent.keepArtifact": {
		params: z.object({ sessionId: z.string(), path: z.string() }),
		result: z.object({}),
	},
	// Decides one of the chat's open issue drafts: its card folds, and a line
	// saying what became of it goes to the chat through its prompt queue.
	// Refused for a draft already decided or replaced.
	"agent.decideIssueDraft": {
		params: z.object({
			sessionId: z.string(),
			id: z.string(),
			decision: issueDraftDecision,
		}),
		result: z.object({}),
	},
};

export const agentEvents = {
	"agent.event": sessionEvent,
	"agent.activated": z.object({ worktree: z.string(), sessionId: z.string() }),
	// What core knows of a provider changed on the SSH host, or on this
	// machine without `host`.
	"providers.changed": z.object({ host: z.string().exactOptional() }),
	// A provider's sign-in or update command ended, done or not.
	"providers.commandEnded": z.object({ provider: z.string() }),
	"context.changed": z.object({}),
};
