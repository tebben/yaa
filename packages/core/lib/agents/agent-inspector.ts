import type { AgentEvent } from "@yaa/contracts/agent-events";
import { errorMessage } from "@yaa/contracts/errors";
import type { AgentReport, ProviderStatus } from "@yaa/contracts/providers";
import { SignInRequired } from "./acp-session.ts";
import type { ScratchAgents } from "./scratch-agents.ts";

const OPEN_TIMEOUT_MS = 30_000;

export type AgentInspectorOptions = {
	status(provider: string): Promise<ProviderStatus>;
	// The command that signs the provider's agent in, if its plugin names one.
	login(provider: string): string | undefined;
	agents: ScratchAgents;
};

const models = (events: readonly AgentEvent[]) => {
	const config = events.findLast((event) => event.type === "config");
	const option = config?.options.find(({ category }) => category === "model");
	return {
		models: option?.choices ?? [],
		...(typeof option?.value === "string" ? { model: option.value } : {}),
		...(option === undefined ? {} : { modelConfigId: option.id }),
	};
};

// Whether each provider's agent is connected: installed, and opening a
// session, which is also where its models come from. A session without a
// prompt leaves nothing behind
// (docs/decisions/0014-acp-coverage.md).
export const createAgentInspector = ({
	status,
	login,
	agents,
}: AgentInspectorOptions) => {
	const open = (provider: string, events: AgentEvent[]) =>
		agents.run(provider, {
			emit: (event) => events.push(event),
			use: async () => {},
			timeoutMs: OPEN_TIMEOUT_MS,
			late: `The agent opened no session in ${OPEN_TIMEOUT_MS / 1000} s`,
		});

	return {
		async inspect(provider: string): Promise<AgentReport> {
			try {
				const found = await status(provider);
				if (found.state === "missing") return found;
				const { version } = found;
				if (found.state === "signed-out") {
					const command = login(provider);
					const how =
						command === undefined
							? "Sign in with the agent's own command."
							: `Sign in from a chat, or run \`${command}\` in a terminal.`;
					return { state: "signed-out", version, how };
				}
				const events: AgentEvent[] = [];
				try {
					await open(provider, events);
				} catch (error) {
					if (!(error instanceof SignInRequired)) throw error;
					return { state: "signed-out", version, how: error.message };
				}
				const { account } = found;
				return {
					state: "connected",
					version,
					...(account === undefined ? {} : { account }),
					...models(events),
				};
			} catch (error) {
				return { state: "failed", problem: errorMessage(error) };
			}
		},
	};
};

export type AgentInspector = ReturnType<typeof createAgentInspector>;
