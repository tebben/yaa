import type { RequestUsage } from "@yaa/plugin-api";
import * as z from "zod";
import {
	type Field,
	fieldsOf,
	messageOf,
	numberOf,
	textOf,
} from "./protobuf.ts";

// What the CLI keeps of a conversation in
// `~/.gemini/antigravity-cli/conversations/<session>.db`, as far as the
// provider reads it (agy 1.5.25; the format is the CLI's own and has no
// schema, so these field numbers come from comparing the stored figures with
// the turns ACP reported, and with tokscale's, on 2026-12-06):
//
// - `gen_metadata.data`: one request to a model. Field 1 holds its usage in
//   field 4 and the model's name in field 19. In the usage: 2 is the new
//   input, 5 the cache reads, 7 an id of the response, 9 the reasoning and 10
//   the output without it. No cache writes are told.
// - `steps.metadata`: a step of the conversation, with the same usage in field
//   9 (id in its field 7) and, in field 7, when the step completed, as
//   seconds and nanoseconds. A step without a model name is a request the
//   usage log leaves out: the ones seen are the CLI's own summaries, which
//   ACP counts but the conversation does not name a model for, and come to
//   up to 3% of a turn.

export const steps = z.array(z.object({ metadata: z.instanceof(Uint8Array) }));
export const generations = z.array(
	z.object({ data: z.instanceof(Uint8Array) }),
);

const USAGE_ID = 7;

const milliseconds = (time: readonly Field[]) =>
	(numberOf(time, 1) ?? 0) * 1000 + Math.floor((numberOf(time, 2) ?? 0) / 1e6);

// The model names the CLI stores that are not the names of the models behind
// them, as tokscale resolves them: an orchestrator and a worker are the
// model they run on. An effort (`-high`) is not part of the model.
const MODELS: Readonly<Record<string, string>> = {
	"gemini-pro-orchestrator-neon": "gemini-4-neon",
	"gemini-flash-worker-agy": "gemini-4-hydrogen",
};

export const modelName = (stored: string): string =>
	MODELS[stored] ?? stored.replace(/-(low|medium|high)$/, "");

// The requests of the conversation that ended after `after` and up to
// `until`, oldest first. One that cannot be placed in time fails the read, so
// that core keeps the report ACP gave and not a part of the turn.
export const parseUsageLog = (
	conversation: {
		steps: readonly Uint8Array[];
		generations: readonly Uint8Array[];
	},
	after: number,
	until: number,
): RequestUsage[] => {
	// When each response completed.
	const completed = new Map<string, number>();
	for (const step of conversation.steps) {
		const fields = fieldsOf(step);
		const id = textOf(messageOf(fields, 9) ?? [], USAGE_ID);
		const time = messageOf(fields, 7);
		if (id !== undefined && time !== undefined) {
			completed.set(id, milliseconds(time));
		}
	}
	const requests: RequestUsage[] = [];
	for (const generation of conversation.generations) {
		const request = messageOf(fieldsOf(generation), 1);
		const stored = textOf(request ?? [], 19);
		const usage = messageOf(request ?? [], 4);
		if (stored === undefined || stored === "" || usage === undefined) continue;
		const id = textOf(usage, USAGE_ID);
		const at = id === undefined ? undefined : completed.get(id);
		if (at === undefined) {
			throw new Error(`A request of ${stored} has no step that ended it`);
		}
		if (at <= after || at > until) continue;
		const input = numberOf(usage, 2) ?? 0;
		const cacheRead = numberOf(usage, 5) ?? 0;
		const reasoning = numberOf(usage, 9) ?? 0;
		// The reasoning is part of the output, as ACP reports it.
		const output = (numberOf(usage, 10) ?? 0) + reasoning;
		requests.push({
			at,
			model: modelName(stored),
			tokens: {
				input,
				output,
				total: input + output + cacheRead,
				thought: reasoning,
				cacheRead,
			},
		});
	}
	return requests.sort((first, second) => first.at - second.at);
};
