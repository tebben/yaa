import type { AgentEvent } from "@yaa/contracts/agent-events";
import type { UsageTokens } from "@yaa/contracts/usage-protocol";
import { endsTurn } from "../agents/work-under-way.ts";

// What one turn used, from its chat's events (docs/spec/08-usage-cost.md).
export type TurnUsage = {
	// In milliseconds: from the prompt to the end, less the time a permission
	// request or question waited on the user.
	agentTime: number;
	model: string | undefined;
	tokens: UsageTokens | undefined;
};

type TurnTokens = NonNullable<
	Extract<AgentEvent, { type: "turn.end" }>["tokens"]
>;

// A prompt starts a turn, unless it was sent into one that ran.
const starts = (event: AgentEvent) =>
	event.type === "prompt" && event.steered !== true;

// ACP's total holds every kind of token, so reasoning is counted apart from
// the output when the total has room for it beside the others.
const usageTokens = ({
	input,
	output,
	total,
	thought = 0,
	cacheRead = 0,
	cacheWrite = 0,
}: TurnTokens): UsageTokens => {
	const cached = cacheRead + cacheWrite;
	const apart = total - input - output - cached >= thought;
	return { input, output, cached, reasoning: apart ? thought : 0 };
};

// How long, up to `end`, at least one request or question waited for an
// answer.
const waited = (events: readonly AgentEvent[], end: number) => {
	const open = new Set<string>();
	let since = 0;
	let total = 0;
	for (const event of events) {
		if (event.type === "permission" || event.type === "question") {
			if (open.size === 0) since = event.at ?? end;
			open.add(event.requestId);
		} else if (
			event.type === "permission.resolved" ||
			event.type === "question.resolved"
		) {
			if (open.delete(event.requestId) && open.size === 0) {
				total += (event.at ?? end) - since;
			}
		}
	}
	return open.size === 0 ? total : total + end - since;
};

// The model the agent says the turn's usage is of, else the one picked in its
// options (docs/decisions/0065-response-usage.md).
const model = (
	chat: readonly AgentEvent[],
	turn: readonly AgentEvent[],
): string | undefined => {
	const said = turn.findLast(
		(event) => event.type === "usage" && event.model !== undefined,
	);
	if (said?.type === "usage") return said.model;
	const config = chat.findLast((event) => event.type === "config");
	const picked = config?.options.find(({ category }) => category === "model");
	if (picked === undefined) return undefined;
	return (
		picked.choices?.find(({ value }) => value === picked.value)?.label ??
		String(picked.value)
	);
};

// The usage of the turn that the last of a chat's events ended, as having run
// until `end`; undefined when that event ended no turn.
export const turnUsage = (
	events: readonly AgentEvent[],
	end: number,
): TurnUsage | undefined => {
	const last = events.at(-1);
	if (last === undefined || !endsTurn(last)) return undefined;
	const turn = events.slice(events.findLastIndex(starts));
	const [prompt] = turn;
	if (prompt === undefined || !starts(prompt) || prompt.at === undefined) {
		return undefined;
	}
	// An earlier end took the turn already, as when a crashed agent's request
	// fails after the crash was reported.
	if (turn.slice(0, -1).some(endsTurn)) return undefined;
	return {
		agentTime: Math.max(0, end - prompt.at - waited(turn, end)),
		model: model(events, turn),
		tokens:
			last.type === "turn.end" && last.tokens !== undefined
				? usageTokens(last.tokens)
				: undefined,
	};
};
