import type { coreEvent } from "@yaa/contracts/core-events";
import type {
	RunLabel,
	StateDetail,
	WorktreeState,
} from "@yaa/contracts/worktree-state";
import type { EventLog } from "../storage/event-log.ts";
import {
	detailOf,
	isUnread,
	reduceState,
	runLabelOf,
	type StateEvent,
	type StateSources,
	stateOf,
} from "./reduce-state.ts";

type States = Record<string, WorktreeState>;
type Details = Record<string, StateDetail>;
type Runs = Record<string, RunLabel>;

export type StateTracker = {
	// Folds the event into the states, and writes it to the log unless it is
	// one core only folds in.
	append(event: StateEvent): void;
	// Every worktree that is not idle.
	states(): States;
	// When the state of each worktree that is not idle began, and why.
	details(): Details;
	// The label of each worktree's workflow run, an idle one's too.
	runs(): Runs;
	// Whether the chat has a reply nobody has seen.
	unread(chat: string): boolean;
	// Called after an event changes a worktree's state or its detail.
	onChange(listener: () => void): void;
};

const derive = (sources: StateSources) => {
	const busy = [...sources].flatMap(([id, of]) => {
		const state = stateOf(of);
		return state === "idle" ? [] : [{ id, state, detail: detailOf(of) }];
	});
	const runs = [...sources].flatMap(([id, of]) => {
		const label = runLabelOf(of);
		return label === undefined ? [] : [[id, label] as const];
	});
	return {
		states: Object.fromEntries(busy.map(({ id, state }) => [id, state])),
		details: Object.fromEntries(busy.map(({ id, detail }) => [id, detail])),
		runs: Object.fromEntries(runs),
	};
};

const same = (a: ReturnType<typeof derive>, b: ReturnType<typeof derive>) =>
	JSON.stringify(a) === JSON.stringify(b);

// The worktrees' states, derived from the whole event log and then from each
// event appended through here, so they are the same after a restart.
export const createStateTracker = (
	log: EventLog<typeof coreEvent>,
	now: () => number = Date.now,
): StateTracker => {
	let sources: StateSources = new Map();
	let after = 0;
	for (let page = log.read(); page.length > 0; page = log.read({ after })) {
		for (const { seq, at, event } of page) {
			sources = reduceState(sources, event, at);
			after = seq;
		}
	}
	let derived = derive(sources);
	const listeners = new Set<() => void>();

	return {
		append(event) {
			const at = event.type === "chat.tool" ? now() : log.append(event).at;
			sources = reduceState(sources, event, at);
			const next = derive(sources);
			if (same(derived, next)) return;
			derived = next;
			for (const listener of listeners) listener();
		},
		states: () => derived.states,
		details: () => derived.details,
		runs: () => derived.runs,
		unread: (chat) => isUnread(sources, chat),
		onChange(listener) {
			listeners.add(listener);
		},
	};
};
