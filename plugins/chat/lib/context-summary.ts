import type { Transcript } from "./transcript.ts";

// From how full on the meter says its percentage without being pointed at.
const NEARLY_FULL = 80;

// What the context meter says about how full the agent's context is: how
// full the ring is, the percentage to show beside it, and the lines of its
// tooltip. Undefined before any usage. What is loaded is on the chip beside
// it.
export const contextSummary = ({ usage }: Pick<Transcript, "usage">) => {
	const percent =
		usage === undefined ? 0 : Math.round((usage.used / usage.size) * 100);
	const lines = [
		...(usage === undefined
			? []
			: [
					`${percent}% of the context used`,
					`${usage.used.toLocaleString("en-US")} of ${usage.size.toLocaleString("en-US")} tokens`,
				]),
		...(usage?.cost
			? [`${usage.cost.amount.toFixed(3)} ${usage.cost.currency}`]
			: []),
	];
	return lines.length === 0
		? undefined
		: {
				percent,
				shown: percent >= NEARLY_FULL ? `${percent}%` : undefined,
				detail: lines.join("\n"),
			};
};
