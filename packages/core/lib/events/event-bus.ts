import type {
	AppEvent,
	LoggedEvent,
	TriggerOutcome,
} from "@yaa/contracts/app-events";

// What a subscriber made of an event: for workflows, the runs it started
// and the triggers it skipped, with why.
export type EventListener = (
	event: AppEvent,
) => readonly TriggerOutcome[] | Promise<readonly TriggerOutcome[]>;

export type EventBusOptions = {
	// The log changed: an event came, or a subscriber answered one.
	changed(): void;
	failed(event: AppEvent, error: unknown): void;
	limit?: number;
	now?: () => number;
};

// The app-wide event bus (docs/spec/10-workflows.md, Triggers): features
// publish what happened, subscribers act on it, and the bus keeps the latest
// events with what each led to.
export const createEventBus = ({
	changed,
	failed,
	limit = 200,
	now = Date.now,
}: EventBusOptions) => {
	const listeners = new Set<EventListener>();
	let log: LoggedEvent[] = [];
	let ids = 0;

	return {
		publish(event: AppEvent): void {
			ids += 1;
			const logged: LoggedEvent = { id: ids, at: now(), event, outcomes: [] };
			log = [logged, ...log].slice(0, limit);
			changed();
			for (const listener of listeners) {
				Promise.resolve()
					.then(() => listener(event))
					.then((outcomes) => {
						if (outcomes.length === 0) return;
						logged.outcomes = [...logged.outcomes, ...outcomes];
						changed();
					})
					.catch((error: unknown) => failed(event, error));
			}
		},
		subscribe(listener: EventListener): () => void {
			listeners.add(listener);
			return () => listeners.delete(listener);
		},
		// The latest events, newest first.
		recent: (): readonly LoggedEvent[] => log,
	};
};

export type EventBus = ReturnType<typeof createEventBus>;
