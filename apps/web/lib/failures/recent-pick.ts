import type { PaletteSource } from "../palette/index.ts";
import type { Failure, FailureState } from "./failure-list.ts";

const stateNames: Record<FailureState, string> = {
	showing: "Showing",
	expired: "Expired",
	dismissed: "Dismissed",
	cleared: "Cleared",
};

// The time of day on the 24-hour clock (docs/decisions/0111-24-hour-clock.md).
const clock = (at: number) =>
	new Date(at).toLocaleTimeString(undefined, {
		hour: "2-digit",
		minute: "2-digit",
		second: "2-digit",
		hourCycle: "h23",
	});

// The session's failures, newest first, as a step of the palette; picking
// one copies its message.
export const recentPick = (
	failures: readonly Failure[],
	copy: (text: string) => void,
): PaletteSource => {
	const items = failures.map((failure, index) => ({
		id: String(index),
		label:
			failure.count > 1
				? `${failure.message} ×${failure.count}`
				: failure.message,
		detail: `${stateNames[failure.state]} · ${clock(failure.at)}`,
		wrap: true,
	}));
	return {
		label: "Recent failures",
		placeholder: "Recent failures; pick one to copy it",
		items: (query) => {
			const words = query.toLowerCase();
			return items.filter(({ label }) => label.toLowerCase().includes(words));
		},
		empty: (query) => (query === "" ? "Nothing failed" : "No failure matches"),
		accept: (item) => {
			const failure = failures[Number(item.id)];
			if (failure !== undefined) copy(failure.message);
		},
	};
};
