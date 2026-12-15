import type { AgentEvent, PromptAttachment } from "@yaa/contracts/agent-events";
import {
	applyPermissionMode,
	type PermissionModeMapping,
} from "@yaa/contracts/permission-modes";
import type { AgentModelChoice } from "@yaa/contracts/settings";
import type { AcpSession } from "./acp-session.ts";
import type { ScratchAgents } from "./scratch-agents.ts";

const TIMEOUT_MS = 90_000;

type Options = {
	agents: ScratchAgents;
	permissionModes(provider: string): PermissionModeMapping | undefined;
};

type Config = Extract<AgentEvent, { type: "config" }>["options"];

// Puts the session on the model, in the mode that asks before every action,
// whatever the user's own agent configuration says.
const configure = async (
	session: AcpSession,
	{ model }: AgentModelChoice,
	mapping: PermissionModeMapping | undefined,
	options: () => Config,
) => {
	const option = options().find(({ category }) => category === "model");
	if (option === undefined || !option.choices?.some((c) => c.value === model)) {
		throw new Error(
			`The agent offers no model ${model}: pick another in Settings, under Generated text`,
		);
	}
	if (option.value !== model) await session.setConfig(option.id, model);
	if (mapping === undefined) return;
	const applied = applyPermissionMode(mapping, "ask", options());
	if (applied.action === "set") {
		await session.setConfig(mapping.option, applied.value);
	}
};

// A one-shot call to a model through its agent: one session, one prompt
// with its attachments, deleted afterwards (docs/spec/05-agents-chat.md).
// Anything the agent asks permission for is refused: the reply is all that
// is wanted.
export const createOneShot =
	({ agents, permissionModes }: Options) =>
	async (
		choice: AgentModelChoice,
		prompt: string,
		attachments: readonly PromptAttachment[],
	): Promise<string> => {
		let config: Config = [];
		let reply = "";
		let handle: (event: AgentEvent) => void = () => {};
		await agents.run(choice.provider, {
			timeoutMs: TIMEOUT_MS,
			late: `The model did not answer in ${TIMEOUT_MS / 1000} s`,
			emit(event) {
				if (event.type === "config") config = event.options;
				else handle(event);
			},
			async use(session) {
				await configure(
					session,
					choice,
					permissionModes(choice.provider),
					() => config,
				);
				await new Promise<void>((resolve, reject) => {
					handle = (event) => {
						if (event.type === "message") reply += event.text;
						else if (event.type === "permission") {
							const refusal = event.options.find(
								({ kind }) => kind === "reject_once",
							);
							if (refusal === undefined) session.cancel();
							else {
								session.answerPermission(event.requestId, refusal.optionId);
							}
						} else if (event.type === "question") {
							session.answerQuestion(event.requestId, { action: "decline" });
						} else if (event.type === "error") {
							reject(new Error(event.message));
						} else if (event.type === "turn.end") {
							if (event.stopReason === "end_turn") resolve();
							else {
								reject(new Error(`The model stopped: ${event.stopReason}`));
							}
						}
					};
					session.prompt(prompt, attachments);
				});
				await session.delete();
			},
		});
		if (reply.trim() === "") throw new Error("The model replied with nothing");
		return reply;
	};
