import type { PromptAttachment } from "@yaa/contracts/agent-events";
import type { AgentModelChoice, ModelChoice } from "@yaa/contracts/settings";
import type { ModelServers } from "./model-servers.ts";

type CompleteOptions = {
	// A one-shot through an agent (agents/one-shot.ts).
	oneShot(
		choice: AgentModelChoice,
		prompt: string,
		attachments: readonly PromptAttachment[],
	): Promise<string>;
	servers: Pick<ModelServers, "complete">;
};

// A one-shot on the model a setting picks, an agent's or a model server's
// (docs/spec/05-agents-chat.md, Generated text). A model server gets the
// images among the attachments.
export const createComplete =
	({ oneShot, servers }: CompleteOptions) =>
	(
		choice: ModelChoice,
		prompt: string,
		attachments: readonly PromptAttachment[],
	): Promise<string> =>
		"server" in choice
			? servers.complete(
					choice.server,
					choice.model,
					prompt,
					attachments.flatMap((attachment) =>
						attachment.type === "image" ? [attachment.data] : [],
					),
				)
			: oneShot(choice, prompt, attachments);
