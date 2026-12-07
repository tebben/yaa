import type { QueuedPrompt } from "@yaa/contracts/agent-events";

type Pending = { message: QueuedPrompt; steer: boolean };

// Reserves dispatch as well as the turn: opening a session and steering both
// cross async boundaries before the next prompt event can be observed.
export const createPromptQueue = ({
	send,
	changed,
	failed,
	initial = [],
	running = false,
}: {
	send(message: QueuedPrompt, steer: boolean): Promise<void>;
	changed(messages: QueuedPrompt[]): void;
	failed(error: unknown): void;
	initial?: readonly QueuedPrompt[];
	running?: boolean;
}) => {
	const pending: Pending[] = initial.map((message) => ({
		message,
		steer: false,
	}));
	let dispatching: Pending | undefined;
	let paused = initial.length > 0;
	const emit = () => changed(pending.map(({ message }) => message));

	const drain = async (): Promise<void> => {
		if (dispatching !== undefined || paused) return;
		const steering = pending.findIndex(({ steer }) => steer);
		const index = steering >= 0 ? steering : running ? -1 : 0;
		const next = pending[index];
		if (next === undefined) return;
		dispatching = next;
		pending.splice(index, 1);
		emit();
		try {
			await send(next.message, next.steer);
		} catch (error) {
			paused = true;
			pending.unshift({ ...next, steer: false });
			emit();
			failed(error);
		} finally {
			dispatching = undefined;
		}
		if (!paused) await drain();
	};

	return {
		get messages() {
			return pending.map(({ message }) => message);
		},
		get current() {
			return dispatching?.message;
		},
		async enqueue(message: QueuedPrompt, steer = false) {
			pending.push({ message, steer });
			paused = false;
			emit();
			await drain();
		},
		remove(id: string): QueuedPrompt {
			const index = pending.findIndex(({ message }) => message.id === id);
			const one = pending[index];
			if (one === undefined)
				throw new Error("This message is no longer queued");
			pending.splice(index, 1);
			emit();
			return one.message;
		},
		steer(id: string) {
			const message = this.remove(id);
			return this.enqueue(message, true);
		},
		started() {
			running = true;
			paused = false;
		},
		async ended(success: boolean) {
			running = false;
			paused ||= !success;
			await drain();
		},
	};
};
