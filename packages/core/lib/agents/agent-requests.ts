import type { agentRequests } from "@yaa/contracts/agent-protocol";
import type { CoreProtocol } from "@yaa/contracts/core-protocol";
import type { Handlers } from "@yaa/contracts/server";
import type { Artifacts } from "../artifacts/artifacts.ts";
import type { IssueDrafts } from "../new-issue/issue-drafts.ts";
import type { AgentContext } from "./agent-context.ts";
import type { AgentInspector } from "./agent-inspector.ts";
import type { AgentSessions } from "./agent-sessions.ts";
import type { ProviderStatuses } from "./provider-statuses.ts";

type Options = {
	providerStatuses: ProviderStatuses;
	agents: AgentSessions;
	artifacts: Artifacts;
	issueDrafts: Pick<IssueDrafts, "decide">;
	agentContext: AgentContext;
	agentInspector: AgentInspector;
	signIn(worktree: string, provider: string): { terminal: string };
	update(worktree: string, provider: string): { terminal: string };
	// The latest version of the provider's agent.
	latest(provider: string): Promise<string>;
	// The SSH host a worktree is on, undefined on this machine.
	host(worktree: string): string | undefined;
	// The agent the worktree's project names for its new chats.
	defaultAgent(worktree: string): string | undefined;
};

export const createAgentRequests = ({
	providerStatuses,
	agents,
	artifacts,
	issueDrafts,
	agentContext,
	agentInspector,
	signIn,
	update,
	latest,
	host,
	defaultAgent,
}: Options): Pick<Handlers<CoreProtocol>, keyof typeof agentRequests> => ({
	"providers.status": ({ provider, worktree }) =>
		providerStatuses.status(
			provider,
			worktree === undefined ? undefined : host(worktree),
		),
	"providers.check": ({ provider, worktree }) =>
		providerStatuses.check(
			provider,
			worktree === undefined ? undefined : host(worktree),
		),
	"providers.list": ({ worktree }) => {
		const providers = providerStatuses.list(host(worktree));
		const chosen = defaultAgent(worktree);
		return providers.some(({ provider }) => provider === chosen)
			? { providers, defaultAgent: chosen }
			: { providers };
	},
	"providers.inspect": ({ provider }) => agentInspector.inspect(provider),
	"context.discover": async ({ worktree }) => ({
		providers: await agentContext.discover(worktree),
	}),
	"context.toggles": ({ worktree }) => agentContext.toggles(worktree),
	"context.set": (change) => {
		agentContext.set(change);
		return {};
	},
	"agent.restart": async ({ sessionId }) => {
		await agents.restart(sessionId);
		return {};
	},
	"agent.signIn": ({ worktree, provider }) => signIn(worktree, provider),
	"agent.update": ({ worktree, provider }) => update(worktree, provider),
	"providers.latest": async ({ provider }) => ({
		version: await latest(provider),
	}),
	// A start that fails may be the first sign the agent went or signed out.
	"agent.start": async ({ worktree, provider }) => {
		try {
			return { sessionId: await agents.start(worktree, provider) };
		} catch (error) {
			providerStatuses.recheck(provider, host(worktree));
			throw error;
		}
	},
	"agent.sessions": ({ worktree }) => ({
		sessions: agents.list(worktree),
	}),
	"agent.active": ({ worktree }) => ({
		sessionId: agents.active(worktree) ?? null,
	}),
	"agent.activate": ({ sessionId }) => {
		agents.activate(sessionId);
		return {};
	},
	"agent.view": ({ sessionId, viewing }) => {
		agents.view(sessionId, viewing);
		return {};
	},
	"agent.prompt": async ({ sessionId, text, attachments }) => {
		await agents.prompt(sessionId, text, attachments);
		return {};
	},
	"agent.steer": async ({ sessionId, text, attachments }) => {
		await agents.steer(sessionId, text, attachments);
		return {};
	},
	"agent.dequeue": ({ sessionId, id }) => agents.dequeue(sessionId, id),
	"agent.steerQueued": async ({ sessionId, id }) => {
		await agents.steerQueued(sessionId, id);
		return {};
	},
	"agent.setConfig": async ({ sessionId, configId, value }) => {
		await agents.pickConfig(sessionId, configId, value);
		return {};
	},
	"agent.cancel": ({ sessionId }) => {
		agents.cancel(sessionId);
		return {};
	},
	"agent.answerPermission": ({ sessionId, requestId, optionId }) => {
		agents.answerPermission(sessionId, requestId, optionId);
		return {};
	},
	"agent.answerQuestion": ({ sessionId, requestId, answer }) => {
		agents.answerQuestion(sessionId, requestId, answer);
		return {};
	},
	"agent.keepArtifact": async ({ sessionId, path }) => {
		await artifacts.keep(sessionId, path);
		return {};
	},
	"agent.decideIssueDraft": ({ sessionId, id, decision }) => {
		issueDrafts.decide(sessionId, id, decision);
		return {};
	},
});
