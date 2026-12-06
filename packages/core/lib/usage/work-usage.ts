import type { AgentEvent } from "@yaa/contracts/agent-events";
import type { TokenReport, UsageTokens } from "@yaa/contracts/usage-protocol";

// What one stretch of an agent's work used, from its chat's events: a turn,
// or what the agent did on its own between turns
// (docs/spec/08-usage-cost.md).
export type WorkUsage = {
	// In milliseconds, less the time a permission request or question waited
	// on the user.
	agentTime: number;
	model: string | undefined;
	tokens: UsageTokens | undefined;
	// Whether a prompt started it, and not the agent on its own.
	turn: boolean;
};

// An agent that says what it does reports a last moment of work after most
// turns, which is its settling and no work of its own.
const SETTLING_MS = 1000;

type TurnTokens = NonNullable<
	Extract<AgentEvent, { type: "turn.end" }>["tokens"]
>;

// A stretch of work in a chat's events: from the one at `from`, which was at
// `at`.
type Stretch = { kind: "turn" | "own"; from: number; at: number };

// The stretch that the last event ended. A prompt starts a turn unless it was
// sent into one that runs; the agent works on its own from when it says it
// works outside a turn, or goes on working as a turn ends.
const endedByLast = (events: readonly AgentEvent[]): Stretch | undefined => {
	let open: Stretch | undefined;
	let ended: Stretch | undefined;
	let working = false;
	for (const [index, event] of events.entries()) {
		ended = undefined;
		// Events without a time are older than usage.
		const start = (kind: Stretch["kind"]) =>
			event.at === undefined ? undefined : { kind, from: index, at: event.at };
		const end = () => {
			ended = open;
			open = undefined;
		};
		switch (event.type) {
			case "prompt":
				if (event.steered === true) break;
				end();
				open = start("turn");
				break;
			case "turn.end":
			case "error":
				if (open?.kind !== "turn") break;
				end();
				if (working) open = start("own");
				break;
			case "interrupted":
				end();
				working = false;
				break;
			case "agent.working":
				working = event.working;
				if (working) open ??= start("own");
				else if (open?.kind === "own") end();
				break;
		}
	}
	return ended;
};

// The five buckets of a turn's report, as its provider says it maps
// (docs/decisions/0104-token-buckets.md): the cache comes out of the input
// where the input holds it, and the reasoning out of the output, which holds
// it for every agent.
const usageTokens = (
	{ input, output, thought, cacheRead = 0, cacheWrite = 0 }: TurnTokens,
	{ inputHoldsCache }: TokenReport,
): UsageTokens | undefined => {
	const tokens = {
		input: inputHoldsCache ? input - cacheRead - cacheWrite : input,
		output: output - (thought ?? 0),
		reasoning: thought ?? null,
		cacheRead,
		cacheWrite,
	};
	// A report short of its own parts says nothing to count.
	return tokens.input < 0 || tokens.output < 0 ? undefined : tokens;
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

// The model the agent says the work's usage is of, else the one picked in its
// options (docs/decisions/0065-response-usage.md).
const model = (
	chat: readonly AgentEvent[],
	work: readonly AgentEvent[],
): string | undefined => {
	const said = work.findLast(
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

// Whether the event can end a stretch of work.
const mayEnd = (event: AgentEvent) =>
	event.type === "prompt" ||
	event.type === "turn.end" ||
	event.type === "error" ||
	event.type === "interrupted" ||
	(event.type === "agent.working" && !event.working);

// The usage of the work that the last of a chat's events ended, as having run
// until `end`; undefined when that event ended none.
export const workUsage = (
	events: readonly AgentEvent[],
	end: number,
	report: TokenReport,
): WorkUsage | undefined => {
	const last = events.at(-1);
	// Asked with every event, a streamed reply's included: only one that can
	// end work has the history read.
	if (last === undefined || !mayEnd(last)) return undefined;
	const stretch = endedByLast(events);
	if (stretch === undefined) return undefined;
	const work = events.slice(stretch.from);
	const agentTime = Math.max(0, end - stretch.at - waited(work, end));
	if (stretch.kind === "own" && agentTime < SETTLING_MS) return undefined;
	return {
		agentTime,
		model: model(events, work),
		tokens:
			last.type === "turn.end" && last.tokens !== undefined
				? usageTokens(last.tokens, report)
				: undefined,
		turn: stretch.kind === "turn",
	};
};
