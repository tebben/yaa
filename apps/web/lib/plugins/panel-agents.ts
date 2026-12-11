import type { PluginProvider } from "@yaa/contracts/plugin-manifest";
import type { Disposable } from "@yaa/contracts/protocol";
import type { PanelAgents, SubscriptionLimits } from "@yaa/plugin-api/ui";
import type { CoreClient } from "../core-connection.ts";

type PanelAgentsOptions = {
	client: CoreClient;
	worktree: string;
	// The worktree's project, whose config names its default agent.
	project: string;
	providers(): Promise<readonly PluginProvider[]>;
	// Disposes what the panel leaves registered when it closes.
	track(disposable: Disposable): Disposable;
	quota: SubscriptionLimits;
};

// One panel's access to its worktree's agent sessions.
export const createPanelAgents = ({
	client,
	worktree,
	project,
	providers,
	track,
	quota,
}: PanelAgentsOptions): PanelAgents => ({
	providers,
	quota,
	status: (provider) =>
		client.request("providers.status", { provider, worktree }),
	check: (provider) =>
		client.request("providers.check", { provider, worktree }),
	watchStatuses(listener, failed) {
		// Answers can cross; only the latest asked for is told.
		let asked = 0;
		let disposed = false;
		const read = () => {
			const ask = ++asked;
			client.request("providers.list", { worktree }).then((statuses) => {
				if (!disposed && ask === asked) listener(statuses);
			}, failed);
		};
		// Core says which machine changed, not which worktrees are on it, and
		// asking is cheap.
		const changed = client.subscribe("providers.changed", read);
		const configured = client.subscribe(
			"connectors.projectConfigChanged",
			({ project: id }) => {
				if (id === project) read();
			},
		);
		read();
		return track({
			dispose() {
				disposed = true;
				changed.dispose();
				configured.dispose();
			},
		});
	},
	inspect: (provider) => client.request("providers.inspect", { provider }),
	subscribe(listener, failed) {
		// How many events of each session the panel has had; undefined until
		// the history is read. Core answers in order with its events, so one
		// that arrives before the history is in it.
		let had: Map<string, number> | undefined;
		let disposed = false;
		const live = client.subscribe("agent.event", (sent) => {
			if (had === undefined || sent.worktree !== worktree) return;
			const { sessionId, provider, seq, event } = sent;
			if (seq !== (had.get(sessionId) ?? 0)) return;
			had.set(sessionId, seq + 1);
			listener([{ sessionId, provider, events: [event] }]);
		});
		client.request("agent.sessions", { worktree }).then(({ sessions }) => {
			if (disposed) return;
			had = new Map(
				sessions.map(({ sessionId, events }) => [sessionId, events.length]),
			);
			listener(sessions);
		}, failed);
		return track({
			dispose() {
				disposed = true;
				live.dispose();
			},
		});
	},
	watchActive(listener, failed) {
		// A change that arrives before the first answer is newer than it.
		let changed = false;
		let disposed = false;
		const live = client.subscribe("agent.activated", (next) => {
			if (next.worktree !== worktree) return;
			changed = true;
			listener(next.sessionId);
		});
		client.request("agent.active", { worktree }).then(({ sessionId }) => {
			if (!disposed && !changed) listener(sessionId ?? undefined);
		}, failed);
		return track({
			dispose() {
				disposed = true;
				live.dispose();
			},
		});
	},
	async activate(sessionId) {
		await client.request("agent.activate", { sessionId });
	},
	signIn: async (provider) =>
		(await client.request("agent.signIn", { worktree, provider })).terminal,
	async start(provider) {
		const { sessionId } = await client.request("agent.start", {
			worktree,
			provider,
		});
		return sessionId;
	},
	async prompt(sessionId, text, attachments) {
		await client.request("agent.prompt", {
			sessionId,
			text,
			attachments: [...attachments],
		});
	},
	async steer(sessionId, text, attachments) {
		await client.request("agent.steer", {
			sessionId,
			text,
			attachments: [...attachments],
		});
	},
	dequeue: (sessionId, id) =>
		client.request("agent.dequeue", { sessionId, id }),
	async steerQueued(sessionId, id) {
		await client.request("agent.steerQueued", { sessionId, id });
	},
	async view(sessionId, viewing) {
		await client.request("agent.view", { sessionId, viewing });
	},
	async cancel(sessionId) {
		await client.request("agent.cancel", { sessionId });
	},
	async restart(sessionId) {
		await client.request("agent.restart", { sessionId });
	},
	async setConfig(sessionId, configId, value) {
		await client.request("agent.setConfig", { sessionId, configId, value });
	},
	async answerPermission(sessionId, requestId, optionId) {
		await client.request("agent.answerPermission", {
			sessionId,
			requestId,
			optionId,
		});
	},
	async answerQuestion(sessionId, requestId, answer) {
		await client.request("agent.answerQuestion", {
			sessionId,
			requestId,
			answer,
		});
	},
	async keepArtifact(sessionId, path) {
		await client.request("agent.keepArtifact", { sessionId, path });
	},
});
