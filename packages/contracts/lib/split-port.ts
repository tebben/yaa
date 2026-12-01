import * as z from "zod";
import type { Port } from "./port.ts";

const envelope = z.object({
	channel: z.string(),
	message: z.unknown(),
});

// Splits one MessagePort-like transport into two named virtual ports so two
// independent protocols can share a single channel without colliding.
export const splitPort = (
	port: Port,
	first: string,
	second: string,
): [Port, Port] => {
	const states = new Map<
		string,
		{
			messageListeners: Set<(message: unknown) => void>;
			closeListeners: Set<() => void>;
		}
	>([
		[first, { messageListeners: new Set(), closeListeners: new Set() }],
		[second, { messageListeners: new Set(), closeListeners: new Set() }],
	]);

	port.onMessage((raw) => {
		const parsed = envelope.safeParse(raw);
		if (!parsed.success) return;
		const state = states.get(parsed.data.channel);
		if (state === undefined) return;
		for (const listener of state.messageListeners) {
			listener(parsed.data.message);
		}
	});

	port.onClose(() => {
		for (const state of states.values()) {
			for (const listener of state.closeListeners) listener();
		}
	});

	const virtual = (name: string): Port => {
		const state = states.get(name);
		return {
			postMessage(message) {
				port.postMessage({ channel: name, message });
			},
			onMessage(listener) {
				state?.messageListeners.add(listener);
			},
			onClose(listener) {
				state?.closeListeners.add(listener);
			},
			close() {
				port.close();
			},
		};
	};

	return [virtual(first), virtual(second)];
};
