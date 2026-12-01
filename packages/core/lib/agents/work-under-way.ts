import type { AgentEvent } from "@yaa/contracts/agent-events";

// What starts work in a chat, and what ends it. A session opening sends
// `capabilities` first, which ends a resume.
const STARTS = new Set<AgentEvent["type"]>(["prompt", "resuming"]);
const ENDS = new Set<AgentEvent["type"]>([
	"capabilities",
	"turn.end",
	"error",
	"interrupted",
]);

// The events that say whether work is under way: of each group, the last one
// decides.
export const WORK_EVENTS: readonly (readonly AgentEvent["type"][])[] = [
	[...STARTS, ...ENDS],
	["agent.working"],
	["agent.waiting"],
];

// Whether the event ends a turn, if one runs.
export const endsTurn = ({ type }: AgentEvent): boolean =>
	type === "turn.end" || type === "error" || type === "interrupted";

// Whether a turn, or a resume, runs that nothing ended.
export const turnUnderWay = (events: readonly AgentEvent[]) => {
	const last = events.findLast(
		({ type }) => STARTS.has(type) || ENDS.has(type),
	);
	return last !== undefined && STARTS.has(last.type);
};

// Whether the agent says it works, apart from turns.
const reportsWorking = (events: readonly AgentEvent[]) =>
	events.findLast((event) => event.type === "agent.working")?.working === true;

// Whether a chat's events leave work under way: a turn, or a resume, that
// nothing ended, or an agent working on its own. Background tasks it only
// waits on are none. After a restart that work is over.
export const workUnderWay = (events: readonly AgentEvent[]): boolean =>
	turnUnderWay(events) || reportsWorking(events);

// The events that take back what an agent that is gone said it was doing and
// waiting on.
export const gone = (events: readonly AgentEvent[]): AgentEvent[] => {
	const waiting = events.findLast((event) => event.type === "agent.waiting");
	return [
		...(reportsWorking(events)
			? [{ type: "agent.working" as const, working: false }]
			: []),
		...(waiting !== undefined && waiting.tasks.length > 0
			? [{ type: "agent.waiting" as const, tasks: [] }]
			: []),
	];
};
