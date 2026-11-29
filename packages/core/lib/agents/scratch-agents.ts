import { mkdir } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import type { AgentEvent } from "@yaa/contracts/agent-events";
import type { Logger } from "@yaa/contracts/log";
import { type AcpSession, openAcpSession } from "./acp-session.ts";
import type { AgentLaunch } from "./agent-launch.ts";
import { type AgentProcess, startAgentProcess } from "./agent-process.ts";
import { UNLISTED } from "./session-context.ts";

export type ScratchAgentsOptions = {
	launch(
		provider: string,
		cwd: string,
		off: typeof UNLISTED.off,
	): Promise<AgentLaunch>;
	// The app's own folder to open sessions in, so none is a worktree's.
	dir: string;
	log: Logger;
	agentLog: Logger;
	start?: typeof startAgentProcess;
};

type Use = {
	emit(event: AgentEvent): void;
	use(session: AcpSession): Promise<void>;
	// How long opening and using the session may take together, and what to
	// say when it takes longer.
	timeoutMs: number;
	late: string;
};

// Agents of the app's own, outside any chat: each runs for one session in
// the scratch folder and ends with it.
export const createScratchAgents = ({
	launch,
	dir,
	log,
	agentLog,
	start = startAgentProcess,
}: ScratchAgentsOptions) => {
	const running = new Set<AgentProcess>();

	return {
		async run(provider: string, { emit, use, timeoutMs, late }: Use) {
			await mkdir(dir, { recursive: true });
			const how = await launch(provider, dir, UNLISTED.off);
			const agent = start({ launch: how, cwd: dir, log: agentLog });
			running.add(agent);
			const timeout = new AbortController();
			const work = async () => {
				const session = await openAcpSession({
					agent,
					cwd: dir,
					meta: how.sessionMeta,
					log,
					emit,
				});
				try {
					await use(session);
				} finally {
					session.close();
				}
			};
			try {
				await Promise.race([
					work(),
					delay(timeoutMs, undefined, { signal: timeout.signal }).then(() => {
						throw new Error(late);
					}),
				]);
			} finally {
				timeout.abort();
				running.delete(agent);
				agent.stop();
			}
		},
		// For when core exits.
		shutdown() {
			for (const agent of running) agent.kill();
		},
	};
};

export type ScratchAgents = ReturnType<typeof createScratchAgents>;
