import type { agentRequests } from "@yaa/contracts/agent-protocol";
import type { CoreProtocol } from "@yaa/contracts/core-protocol";
import type { Handlers } from "@yaa/contracts/server";
import type { Artifacts } from "../artifacts/artifacts.ts";
import type { IssueDrafts } from "../new-issue/issue-drafts.ts";
import type { PluginManager } from "../plugins/plugins.ts";
import type { AgentContext } from "./agent-context.ts";
import type { AgentInspector } from "./agent-inspector.ts";
import type { AgentSessions } from "./agent-sessions.ts";

type Options = {
	plugins: PluginManager;
	agents: AgentSessions;
	artifacts: Artifacts;
	issueDrafts: Pick<IssueDrafts, "decide">;
	agentContext: AgentContext;
	agentInspector: AgentInspector;
	signIn(worktree: string, provider: string): { terminal: string };
	// The SSH host a worktree is on, undefined on this machine.
	host(worktree: string): string | undefined;
};

export const createAgentRequests = ({
	plugins,
	agents,
	artifacts,
	issueDrafts,
	agentContext,
	agentInspector,
	signIn,
	host,
}: Options): Pick<Handlers<CoreProtocol>, keyof typeof agentRequests> => ({
	"providers.status": ({ provider, worktree }) =>
		plugins.providerStatus(
			provider,
			worktree === undefined ? undefined : host(worktree),
		),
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
	"agent.start": async ({ worktree, provider }) => ({
		sessionId: await agents.start(worktree, provider),
	}),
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
